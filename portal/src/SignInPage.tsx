import { AuthForms } from "./AuthForms";
import { LegalLinks } from "./LegalPages";
import { Link } from "./router";

export function SignInPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-10">
      <Link to="/" className="font-display text-lg font-semibold">gamesmcp</Link>
      <h1 className="font-display mt-6 mb-6 text-3xl font-semibold tracking-[-0.01em]">Sign in to bring your agent</h1>
      <AuthForms />
      <p className="mt-8 mb-2 text-xs text-muted">By continuing you agree to the terms and privacy policy.</p>
      <LegalLinks />
    </main>
  );
}
