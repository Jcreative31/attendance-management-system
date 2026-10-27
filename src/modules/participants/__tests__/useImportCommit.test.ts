/**
 * useImportCommit: drives the chunked commit loop (one POST per chunk
 * while the batch is "committing"), passes mapping only on the first call,
 * surfaces server errors and cancels batches.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useImportCommit } from "../hooks/useImportCommit";
import { cancelImportBatch, commitImportBatch } from "../api";
import type { ImportBatch, ImportCommitResult } from "../types";

vi.mock("../api", () => ({
  commitImportBatch: vi.fn(),
  cancelImportBatch: vi.fn(),
}));

const commitMock = vi.mocked(commitImportBatch);
const cancelMock = vi.mocked(cancelImportBatch);

function makeBatch(over: Partial<ImportBatch> = {}): ImportBatch {
  return {
    id: "imp_1",
    program_id: "prog_lead",
    program_name: "Leadership Training 2026",
    file_name: "form.csv",
    uploaded_by: "Tester",
    status: "committing",
    total_rows: 700,
    valid_rows: 700,
    duplicate_rows: 0,
    error_rows: 0,
    committed_rows: 100,
    mapping: { 1: "email" },
    duplicate_strategy: "skip",
    created_at: "2026-10-27T00:00:00.000Z",
    committed_at: null,
    ...over,
  };
}

function makeResult(batch: ImportBatch): ImportCommitResult {
  return { batch, created: batch.committed_rows, updated: 0, skipped: 0, failed: 0 };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useImportCommit", () => {
  it("keeps calling commit while the batch is committing, then finishes", async () => {
    const halfway = makeResult(makeBatch({ status: "committing", committed_rows: 100 }));
    const done = makeResult(
      makeBatch({ status: "committed", committed_rows: 700, created_at: "2026-10-27T00:00:00.000Z" })
    );
    commitMock.mockResolvedValueOnce(halfway).mockResolvedValueOnce(done);

    const { result } = renderHook(() => useImportCommit());
    let finished: ImportCommitResult | null = null;
    await act(async () => {
      finished = await result.current.commit("imp_1", {
        duplicate_strategy: "update",
        mapping: { 1: "email", 2: "first_name" },
      });
    });

    expect(commitMock).toHaveBeenCalledTimes(2);
    // Mapping applies to the first chunk only; the strategy rides along.
    expect(commitMock.mock.calls[0][1]).toEqual({
      duplicate_strategy: "update",
      mapping: { 1: "email", 2: "first_name" },
    });
    expect(commitMock.mock.calls[1][1]).toEqual({ duplicate_strategy: "update" });

    // (TS cannot see the assignment inside act's callback.)
    const outcome = finished as ImportCommitResult | null;
    expect(outcome?.batch.status).toBe("committed");
    expect(result.current.running).toBe(false);
    expect(result.current.result?.batch.committed_rows).toBe(700);
    expect(result.current.error).toBeNull();
  });

  it("stops and reports a server error without marking success", async () => {
    commitMock.mockRejectedValueOnce(new Error("Server exploded"));
    const { result } = renderHook(() => useImportCommit());

    await act(async () => {
      const finished = await result.current.commit("imp_1", { duplicate_strategy: "skip" });
      expect(finished).toBeNull();
    });

    expect(result.current.running).toBe(false);
    expect(result.current.error).toBe("Server exploded");
    expect(result.current.result).toBeNull();
  });

  it("cancels a batch and clears state", async () => {
    cancelMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useImportCommit());

    await act(async () => {
      commitMock
        .mockResolvedValueOnce(makeResult(makeBatch({ status: "committing" })))
        .mockResolvedValueOnce(makeResult(makeBatch({ status: "committed", committed_rows: 700 })));
      await result.current.commit("imp_1", { duplicate_strategy: "skip" });
    });
    expect(result.current.batch).not.toBeNull();

    let cancelled = false;
    await act(async () => {
      cancelled = await result.current.cancel("imp_1");
    });
    expect(cancelled).toBe(true);
    expect(cancelMock).toHaveBeenCalledWith("imp_1");
    expect(result.current.batch).toBeNull();
    expect(result.current.result).toBeNull();
  });

  it("reports a failed cancel without clearing the batch", async () => {
    cancelMock.mockRejectedValue(new Error("Already committed"));
    const { result } = renderHook(() => useImportCommit());

    await act(async () => {
      commitMock
        .mockResolvedValueOnce(makeResult(makeBatch({ status: "committing" })))
        .mockResolvedValueOnce(makeResult(makeBatch({ status: "committed", committed_rows: 700 })));
      await result.current.commit("imp_1", { duplicate_strategy: "skip" });
    });

    let cancelled = true;
    await act(async () => {
      cancelled = await result.current.cancel("imp_1");
    });
    expect(cancelled).toBe(false);
    expect(result.current.error).toBe("Already committed");
    expect(result.current.batch).not.toBeNull();
  });
});
