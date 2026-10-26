import { Link } from "react-router-dom";

/** 403 page for permission-guarded routes. */
export function ForbiddenPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center">
      <h1 className="text-lg font-semibold">403 — Access denied</h1>
      <p className="text-sm text-muted-foreground">You do not have permission to view this page.</p>
      <Link to="/" className="text-sm text-primary underline-offset-4 hover:underline">
        Back to dashboard
      </Link>
    </div>
  );
}
