/**
 * Drives the chunked import commit to completion.
 * The server processes one chunk per POST and returns the updated batch;
 * while status is "committing" we keep calling (that is also the resume
 * path after a reload or a dropped connection). Progress comes from the
 * batch's committed_rows — never a client-side estimate.
 */
import { useCallback, useState } from "react";
import { cancelImportBatch, commitImportBatch } from "../api";
import { errorMessage } from "../utils";
import type { ColumnMapping, DuplicateStrategy, ImportBatch, ImportCommitResult } from "../types";

/** Short pause between chunks so React can paint the progress bar. */
const CHUNK_PAUSE_MS = 150;

/** Safety cap: at 100 rows per chunk this covers 50 000 rows. */
const MAX_CHUNK_CALLS = 500;

interface ImportCommitState {
  batch: ImportBatch | null;
  running: boolean;
  error: string | null;
  result: ImportCommitResult | null;
}

const IDLE: ImportCommitState = { batch: null, running: false, error: null, result: null };

export function useImportCommit() {
  const [state, setState] = useState<ImportCommitState>(IDLE);

  const commit = useCallback(
    async (
      batchId: string,
      options: { duplicate_strategy: DuplicateStrategy; mapping?: ColumnMapping }
    ): Promise<ImportCommitResult | null> => {
      setState((s) => ({ ...s, running: true, error: null, result: null }));
      try {
        // The mapping is authoritative only for the first chunk; later calls
        // just resume the cursor with the same strategy.
        let body: { duplicate_strategy: DuplicateStrategy; mapping?: ColumnMapping } = {
          duplicate_strategy: options.duplicate_strategy,
          ...(options.mapping ? { mapping: options.mapping } : {}),
        };
        for (let call = 0; call < MAX_CHUNK_CALLS; call++) {
          const result = await commitImportBatch(batchId, body);
          if (!result?.batch) throw new Error("The server returned an unexpected response.");
          body = { duplicate_strategy: options.duplicate_strategy };
          setState((s) => ({ ...s, batch: result.batch }));
          if (result.batch.status !== "committing") {
            setState((s) => ({ ...s, running: false, result }));
            return result;
          }
          await new Promise((r) => setTimeout(r, CHUNK_PAUSE_MS));
        }
        throw new Error("The import did not finish. Reload the page — it will resume where it stopped.");
      } catch (e) {
        setState((s) => ({ ...s, running: false, error: errorMessage(e) }));
        return null;
      }
    },
    []
  );

  const cancel = useCallback(async (batchId: string): Promise<boolean> => {
    try {
      await cancelImportBatch(batchId);
      setState(IDLE);
      return true;
    } catch (e) {
      setState((s) => ({ ...s, error: errorMessage(e) }));
      return false;
    }
  }, []);

  const reset = useCallback(() => setState(IDLE), []);

  return { ...state, commit, cancel, reset };
}
