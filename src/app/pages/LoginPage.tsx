import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";

const DEMO_ACCOUNTS = [
  { email: "admin@demo.local", role: "Admin — all permissions" },
  { email: "organizer@demo.local", role: "Organizer — runs programs" },
  { email: "scanner@demo.local", role: "Scanner — staff-scan fallback" },
  { email: "viewer@demo.local", role: "Viewer — read only" },
];

/** Login page. Passwords are handled by the API (httpOnly cookie); dev mock accepts any. */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@demo.local");
  const [password, setPassword] = useState("demo");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/");
    } catch {
      setError("Sign in failed. Check the email and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attendance Management System</CardTitle>
            <CardDescription>Sign in to continue</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="email" className="text-xs">
                  Email
                </Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-8" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="password" className="text-xs">
                  Password
                </Label>
                <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="h-8" />
              </div>
              {error && <p className="text-xs text-destructive">{error}</p>}
              <Button type="submit" disabled={pending} className="h-8">
                {pending ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Demo accounts (any password in demo mode)</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                onClick={() => setEmail(a.email)}
                className="flex items-center justify-between rounded-md px-2 py-1 text-left text-xs hover:bg-muted"
              >
                <span className="font-medium">{a.email}</span>
                <span className="text-muted-foreground">{a.role}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
