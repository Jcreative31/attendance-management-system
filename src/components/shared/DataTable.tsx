import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebounce } from "@/hooks/useDebounce";
import type { Paginated } from "@/types/api";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  /** Fetches a page; MUST be server-side paginated/filtered (never load all rows). */
  fetchPage: (params: { page: number; page_size: number; search?: string }) => Promise<Paginated<T>>;
  /** Remount identity when external filters change (e.g. programId). */
  filterKey?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  toolbar?: React.ReactNode;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  rowKey?: (row: T) => string;
  defaultPageSize?: number;
}

/**
 * Shared list table: server-side pagination + debounced search.
 * Loading, empty and error states included (compact 14px admin sizing).
 */
export function DataTable<T>({
  columns,
  fetchPage,
  filterKey = "",
  searchPlaceholder = "Search…",
  searchable = true,
  toolbar,
  emptyMessage = "No records found.",
  onRowClick,
  rowKey,
  defaultPageSize = 20,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paginated<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPage({ page, page_size: defaultPageSize, search: debouncedSearch || undefined })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch, filterKey, defaultPageSize]);

  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / defaultPageSize));

  return (
    <div className="flex flex-col gap-3">
      {(searchable || toolbar) && (
        <div className="flex flex-wrap items-center gap-2">
          {searchable && (
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-8 w-64 max-w-full text-sm"
              aria-label={searchPlaceholder}
            />
          )}
          {toolbar}
          <div className="ml-auto text-xs text-muted-foreground">
            {loading ? "Loading…" : `${total.toLocaleString()} record${total === 1 ? "" : "s"}`}
          </div>
        </div>
      )}

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              Array.from({ length: Math.min(defaultPageSize, 8) }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {columns.map((c) => (
                    <TableCell key={c.key}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!loading && error && (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-destructive">
                  {error}
                </TableCell>
              </TableRow>
            )}
            {!loading && !error && (data?.items.length ?? 0) === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              !error &&
              data?.items.map((row, i) => (
                <TableRow
                  key={rowKey ? rowKey(row) : i}
                  className={onRowClick ? "cursor-pointer" : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((c) => (
                    <TableCell key={c.key} className={c.className}>
                      {c.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Page {page} of {pageCount}
        </span>
        <div className="flex gap-1">
          <Button variant="outline" size="xs" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="xs" disabled={page >= pageCount || loading} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
