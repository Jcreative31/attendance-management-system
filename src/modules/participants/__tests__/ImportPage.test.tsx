/**
 * Import wizard: program → upload (multipart) → map → preview → chunked
 * commit → result. The api module is mocked; the page drives the flow.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Paginated } from "@/types/api";
import { ImportPage } from "../pages/ImportPage";
import type { ImportBatch, ImportCommitResult, ImportRowPreview } from "../types";

const mocks = vi.hoisted(() => ({
  listPrograms: vi.fn(),
  importFile: vi.fn(),
  listImportRows: vi.fn(),
  commitImportBatch: vi.fn(),
  cancelImportBatch: vi.fn(),
  downloadImportErrors: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  listPrograms: mocks.listPrograms,
  importFile: mocks.importFile,
  listImportRows: mocks.listImportRows,
  commitImportBatch: mocks.commitImportBatch,
  cancelImportBatch: mocks.cancelImportBatch,
  downloadImportErrors: mocks.downloadImportErrors,
}));

vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));

// jsdom lacks these; Radix Select needs them.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

const HEADERS = [
  "Timestamp",
  "Email Address",
  "First Name",
  "Middle Name",
  "Last Name",
  "Birthday",
  "Phone Number",
  "Gender",
  "Region",
  "Province",
  "Municipality / City",
  "Representation",
  "Facebook Profile Link",
  "Company / Organization",
  "Position / Designation",
  "Other Community Organizations / Affiliations",
];

function makeBatch(over: Partial<ImportBatch> = {}): ImportBatch {
  return {
    id: "imp_1",
    program_id: "prog_lead",
    program_name: "Leadership Training 2026",
    file_name: "myc-form.csv",
    uploaded_by: "Tester",
    status: "staged",
    total_rows: 3,
    valid_rows: 2,
    duplicate_rows: 0,
    error_rows: 1,
    committed_rows: 0,
    mapping: { 0: "source_timestamp", 1: "email" }, // auto-matched on upload
    duplicate_strategy: "skip",
    created_at: "2026-10-27T00:00:00.000Z",
    committed_at: null,
    ...over,
  };
}

function makePreview(over: Partial<ImportRowPreview> = {}): ImportRowPreview {
  return {
    row_number: 2,
    status: "valid",
    full_name: "Juan Dela Cruz",
    email: "ju***@example.com",
    province: "South Cotabato",
    municipality: "Koronadal",
    representation: "Young Professional",
    organization: "Example Company Inc.",
    message: null,
    ...over,
  };
}

function makeResult(batch: ImportBatch, over: Partial<ImportCommitResult> = {}): ImportCommitResult {
  return { batch, created: 2, updated: 0, skipped: 0, failed: 1, ...over };
}

function page<T>(items: T[]): Paginated<T> {
  return { items, page: 1, page_size: 20, total: items.length };
}

function renderWizard() {
  return render(
    <MemoryRouter>
      <ImportPage />
    </MemoryRouter>
  );
}

/** Walks the wizard up to the upload step with a program chosen. */
async function goToUpload(user: ReturnType<typeof userEvent.setup>) {
  renderWizard();
  const trigger = await screen.findByRole("combobox", { name: "Program to import into" });
  await user.click(trigger);
  await user.click(await screen.findByRole("option", { name: "Leadership Training 2026" }));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Upload the application form export")).toBeInTheDocument();
}

/** Uploads a fake CSV through the hidden file input. */
async function uploadFile(user: ReturnType<typeof userEvent.setup>) {
  const input = document.getElementById("import-file") as HTMLInputElement;
  await user.upload(input, new File([HEADERS.join(",")], "myc-form.csv", { type: "text/csv" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  // clearAllMocks keeps once-queues — reset them so a failed test can't
  // leak staged commit responses into the next one.
  mocks.commitImportBatch.mockReset();
  localStorage.clear();
  mocks.listPrograms.mockResolvedValue(
    page([{ id: "prog_lead", name: "Leadership Training 2026", threshold_percent: 95 }])
  );
  mocks.importFile.mockResolvedValue({ batch: makeBatch(), headers: HEADERS });
  mocks.listImportRows.mockResolvedValue(
    page([
      makePreview(),
      makePreview({
        row_number: 3,
        status: "error",
        full_name: null,
        email: "ma***@example.com",
        message: "phone: Phone must be a PH mobile number like 09XXXXXXXXX",
      }),
    ])
  );
  mocks.cancelImportBatch.mockResolvedValue({ ok: true });
});

describe("ImportPage wizard", () => {
  it("runs the full flow: upload → map → preview → chunked commit → result", async () => {
    const user = userEvent.setup();
    await goToUpload(user);

    // RA 10173 notice is shown before any file is picked.
    expect(screen.getByText(/RA 10173/)).toBeInTheDocument();

    // Commit runs in chunks while the server reports "committing".
    mocks.commitImportBatch
      .mockResolvedValueOnce(makeResult(makeBatch({ status: "committing", committed_rows: 2 })))
      .mockResolvedValueOnce(
        makeResult(makeBatch({ status: "committed", committed_rows: 3, committed_at: "2026-10-27T01:00:00.000Z" }))
      );

    await uploadFile(user);

    // Map step: auto-matched mapping applied server-side.
    expect(await screen.findByText(/Match columns/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Target for Email Address" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue to preview" }));

    // Preview: server-side counts, masked rows, error message.
    expect(await screen.findByText("Preview — myc-form.csv")).toBeInTheDocument();
    expect(screen.getByText("Juan Dela Cruz")).toBeInTheDocument();
    expect(screen.getByText("ju***@example.com")).toBeInTheDocument();
    expect(screen.getByText(/Phone must be a PH mobile number/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Commit 2 valid rows" }));

    // Progress view, then the final result — no double writes.
    expect(await screen.findByText(/Committing myc-form.csv/)).toBeInTheDocument();
    expect(await screen.findByText("Import committed", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText("Created")).toBeInTheDocument();
    // Backend-pending placeholder stays disabled until an endpoint exists.
    expect(screen.getByRole("button", { name: "Send codes" })).toBeDisabled();
    expect(mocks.commitImportBatch).toHaveBeenCalledTimes(2);
    expect(mocks.commitImportBatch.mock.calls[0][0]).toBe("imp_1");
    expect(mocks.commitImportBatch.mock.calls[0][1]).toMatchObject({ duplicate_strategy: "skip" });
  }, 15_000);

  it("re-uploads with the edited mapping and discards the previous batch", async () => {
    const user = userEvent.setup();
    await goToUpload(user);
    await uploadFile(user);
    expect(await screen.findByText(/Match columns/)).toBeInTheDocument();

    // Change one column target, then apply → old batch discarded, new upload.
    mocks.importFile.mockResolvedValue({ batch: makeBatch({ id: "imp_2" }), headers: HEADERS });
    await user.click(screen.getByRole("combobox", { name: "Target for Middle Name" }));
    await user.click(await screen.findByRole("option", { name: "Ignore" }));
    await user.click(screen.getByRole("button", { name: "Apply mapping" }));

    await waitFor(() => expect(mocks.cancelImportBatch).toHaveBeenCalledWith("imp_1"));
    await waitFor(() =>
      expect(mocks.importFile).toHaveBeenCalledWith(
        "prog_lead",
        expect.any(File),
        expect.objectContaining({ 0: "source_timestamp", 1: "email", 3: "ignore" })
      )
    );
  }, 15_000);

  it("surfaces an upload failure without leaving the step", async () => {
    const user = userEvent.setup();
    await goToUpload(user);
    mocks.importFile.mockRejectedValue(new Error("The file has no data rows."));

    await uploadFile(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("The file has no data rows.");
    expect(screen.getByText("Upload the application form export")).toBeInTheDocument();
  });

  it("discards the staged batch and returns to step one", async () => {
    const user = userEvent.setup();
    await goToUpload(user);
    await uploadFile(user);
    await screen.findByText(/Match columns/);
    await user.click(screen.getByRole("button", { name: "Continue to preview" }));
    await screen.findByText("Preview — myc-form.csv");

    await user.click(screen.getByRole("button", { name: /Discard batch/ }));

    await waitFor(() => expect(mocks.cancelImportBatch).toHaveBeenCalledWith("imp_1"));
    expect(await screen.findByText("Choose a program")).toBeInTheDocument();
  }, 15_000);

  it("reports an interrupted commit with a resume action", async () => {
    const user = userEvent.setup();
    await goToUpload(user);
    await uploadFile(user);
    await screen.findByText(/Match columns/);
    await user.click(screen.getByRole("button", { name: "Continue to preview" }));
    await screen.findByText("Preview — myc-form.csv");

    mocks.commitImportBatch.mockRejectedValueOnce(new Error("Network dropped"));
    await user.click(screen.getByRole("button", { name: "Commit 2 valid rows" }));

    expect(await screen.findByText("Import interrupted")).toBeInTheDocument();
    expect(screen.getByText("Network dropped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resume import/ })).toBeInTheDocument();
  }, 15_000);

  it("disables commit when every row is invalid or duplicated", async () => {
    const user = userEvent.setup();
    mocks.importFile.mockResolvedValue({
      batch: makeBatch({ valid_rows: 0, duplicate_rows: 3 }),
      headers: HEADERS,
    });
    await goToUpload(user);
    await uploadFile(user);
    await screen.findByText(/Match columns/);
    await user.click(screen.getByRole("button", { name: "Continue to preview" }));

    expect(await screen.findByRole("button", { name: "Commit 0 valid rows" })).toBeDisabled();
    expect(mocks.commitImportBatch).not.toHaveBeenCalled();
  });
});
