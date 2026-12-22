import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import AuthSplitLayout from "./AuthSplitLayout";

const RESEND_SECONDS = 60; // matches Supabase's default per-email cooldown

const labelClass =
  "block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5";
const inputClass =
  "w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition";
const primaryBtnClass =
  "w-full bg-teal-600 hover:bg-teal-700 active:bg-teal-800 disabled:opacity-60 text-white font-semibold font-display py-3.5 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 shadow-sm hover:shadow-md";
const secondaryBtnClass =
  "w-full border border-gray-200 hover:bg-gray-50 disabled:opacity-60 disabled:hover:bg-transparent text-gray-700 font-semibold font-display py-3.5 rounded-xl transition-colors";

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

  const errorBox = error && (
    <div
      role="alert"
      className="bg-red-50 border border-red-100 rounded-xl px-4 py-3"
    >
      <p className="text-sm text-red-600">{error}</p>
    </div>
  );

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
          <h1
            ref={sentHeadingRef}
            tabIndex={-1}
            className="font-display font-bold text-3xl text-gray-900 mb-2 focus:outline-none"
          >
            Check your email
          </h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            If an account exists for{" "}
            <span className="font-semibold text-gray-700 break-all">
              {email.trim()}
            </span>
            , a reset link is on its way. The link expires in 1 hour. If it
            doesn't arrive, check your spam folder.
          </p>
        </div>

        <div className="space-y-3">
          {errorBox}

          <button
            type="button"
            onClick={sendLink}
            disabled={loading || cooldown > 0}
            className={secondaryBtnClass}
          >
            {loading
              ? "Sending…"
              : cooldown > 0
                ? `Resend link in ${cooldown}s`
                : "Resend link"}
          </button>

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
        <h1 className="font-display font-bold text-3xl text-gray-900 mb-2">
          Reset your password
        </h1>
        <p className="text-gray-500 text-sm">
          Enter your email and we'll send you a link to set a new password.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="reset-email" className={labelClass}>
            Email address
          </label>
          <input
            id="reset-email"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
            autoFocus
            className={inputClass}
          />
        </div>

        {errorBox}

        <button type="submit" disabled={loading} className={primaryBtnClass}>
          {loading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              Sending…
            </>
          ) : (
            "Send reset link"
          )}
        </button>
      </form>

      {backToSignIn}
    </AuthSplitLayout>
  );
}
