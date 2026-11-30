import { type FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import BrandLogo from '../components/BrandLogo';
import InstallAppButton from '../components/InstallAppButton';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { PasswordInput } from '../components/ui/password-input';
import { Label } from '../components/ui/label';
import { storedDisplayToken } from '../lib/shifts';

/**
 * Email/password login. On success, routes to the dashboard; the guard handles roles.
 * On a work device (a paired check-in screen) it shows the check-in code instead, so opening the
 * app there — or signing out — always returns to the code; `?manage` lets a manager sign in.
 */
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [workDevice] = useState(
    () => storedDisplayToken() !== null && !new URLSearchParams(location.search).has('manage'),
  );
  // Return to the page that sent them here (same-app paths only), else the dashboard.
  const from = (location.state as { from?: string } | null)?.from;
  const returnTo = from?.startsWith('/') && !from.startsWith('//') ? from : '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (workDevice) return <Navigate to="/check-in-display" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(returnTo, { replace: true });
    } catch {
      setError('Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-6">
      <h1 className="mb-8">
        <BrandLogo size="lg" className="text-foreground" />
      </h1>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Sign in</CardTitle>
          <CardDescription>Enter your credentials to access the tracker.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-label="Log in">
            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Password</Label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={submitting} className="mt-1 w-full">
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
      <InstallAppButton className="mt-4" />
      {/* The provider's own logo; brightened slightly in dark mode so the blue wordmark stays
          legible. */}
      <img
        src="/logo.png"
        alt="Right Care Services"
        className="mt-8 h-12 w-auto dark:brightness-[1.2]"
      />
    </main>
  );
}
