import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button, Input, ErrorState } from "../../components/installer/ui";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import AuthSplitLayout from "./AuthSplitLayout";

const RESEND_SECONDS = 60; // matches Supabase's default per-email cooldown

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const location = useLocation();

  // Carry over whatever the installer already typed on the login page
  const [email, setEmail] = useState(location.state?.email ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const sentHeadingRef = useRef(null);

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  // Move focus to the confirmation heading so screen readers announce it
  useEffect(() => {
    if (sent) sentHeadingRef.current?.focus();
  }, [sent]);

  const sendLink = async () => {
    setError(null);
    setLoading(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      const rateLimited =
        err?.status === 429 || /rate limit/i.test(err?.message ?? "");
      setError(
        rateLimited
          ? "Too many requests. Wait a minute, then try again."
          : "We couldn't send the reset link. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendLink();
  };

  const errorBox = error && <ErrorState>{error}</ErrorState>;

  const backToSignIn = (
    <p className="text-center text-sm mt-8">
      <Link
        to="/installer/login"
        className="inline-flex items-center gap-1.5 text-teal-700 hover:text-teal-800 font-semibold transition-colors"
      >
        <ArrowLeft size={14} />
        Back to sign in
      </Link>
    </p>
  );

  /* ── Confirmation state ── */
  if (sent) {
    return (
      <AuthSplitLayout>
        <div className="mb-8">
          <h1 ref={sentHeadingRef} tabIndex={-1} className="mb-2">
            Check your email
          </h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            If an account exists for{" "}
            <span className="font-semibold text-gray-700 break-all">
              {email.trim()}
            </span>
            , a reset link is on its way. If it doesn't arrive, check your spam
            folder.
          </p>
        </div>

        <div className="space-y-3">
          {errorBox}

          <Button
            variant="secondary"
            onClick={sendLink}
            disabled={loading || cooldown > 0}
            className="w-full"
          >
            {loading
              ? "Sending…"
              : cooldown > 0
                ? `Resend link in ${cooldown}s`
                : "Resend link"}
          </Button>

          <button
            type="button"
            onClick={() => {
              setSent(false);
              setError(null);
            }}
            className="w-full text-sm font-medium text-gray-500 hover:text-gray-700 py-2 transition-colors"
          >
            Use a different email
          </button>
        </div>

        {backToSignIn}
      </AuthSplitLayout>
    );
  }

  /* ── Request state ── */
  return (
    <AuthSplitLayout>
      <div className="mb-8">
        <h1 className="mb-2">Reset your password</h1>
        <p className="text-gray-500 text-sm">
          Enter your email and we'll send you a link to set a new password.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          required
          autoFocus
        />
        {errorBox}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      {backToSignIn}
    </AuthSplitLayout>
  );
}
