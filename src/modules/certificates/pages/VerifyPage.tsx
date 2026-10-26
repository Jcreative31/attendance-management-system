import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CertificateVerification } from "@/types/domain";
import { verifyCertificate } from "../api";

/**
 * Public certificate verification page (no login).
 * Confirms a code without exposing personal data beyond name and program.
 */
export function VerifyPage() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<CertificateVerification | null>(null);
  const [pending, setPending] = useState(false);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setPending(true);
    setResult(null);
    try {
      const res = await verifyCertificate(code.trim());
      setResult(res);
    } catch {
      setResult({ valid: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-base">Verify a certificate</CardTitle>
          <CardDescription>Enter the verification code printed on the certificate</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <form onSubmit={check} className="flex gap-2">
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. MYC-0042-XYZ" className="h-8" aria-label="Verification code" />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Checking…" : "Verify"}
            </Button>
          </form>
          {result && (
            <div
              className={`rounded-lg border p-3 text-sm ${result.valid ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive"}`}
              role="status"
            >
              {result.valid ? (
                <>
                  <p className="font-medium">Valid certificate</p>
                  <p className="mt-1 text-xs text-foreground/80">
                    {result.full_name} — {result.program_name}
                    {result.issued_at && <> · issued {new Date(result.issued_at).toLocaleDateString()}</>}
                  </p>
                </>
              ) : (
                <p className="font-medium">No certificate matches that code</p>
              )}
            </div>
          )}
          <Link to="/login" className="text-xs text-muted-foreground hover:text-foreground">
            ← Back to sign in
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
