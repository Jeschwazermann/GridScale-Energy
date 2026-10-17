import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import AuthSplitLayout from "./AuthSplitLayout";

const MIN_LENGTH = 8; // keep in sync with your signup page's rule

const labelClass =
  "block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5";
const inputClass =
  "w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition";
const primaryBtnClass =
  "w-full bg-teal-600 hover:bg-teal-700 active:bg-teal-800 disabled:opacity-60 text-white font-semibold font-display py-3.5 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 shadow-sm hover:shadow-md";

export default function ResetPasswordPage() {
  const { user, loading: authLoading, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();

  // Supabase puts error details in the URL when a link is expired or reused,
  // e.g. #error=access_denied&error_code=otp_expired
  const [linkError] = useState(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    return hash.get("error_code") || query.get("error_code") || null;
  });

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [completed, setCompleted] = useState(false);

  // The recovery link signs the installer in with a short-lived session.
  // No session (or an error in the URL) means the link can't be used.
  const status = completed
    ? "done"
    : authLoading
      ? "checking"
      : !linkError && user
        ? "ready"
        : "invalid";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters for your new password.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      await updatePassword(password);
      setCompleted(true);
      // End the recovery session so the installer signs in with the new password
      await signOut();
      navigate("/installer/login", {
        replace: true,
        state: { notice: "Password updated. Sign in with your new password." },
      });
    } catch (err) {
      setCompleted(false);
      setError(
        err?.message || "We couldn't update your password. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  /* ── Checking the link ── */
  if (status === "checking") {
    return (
      <AuthSplitLayout>
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <div className="w-4 h-4 border-2 border-teal-200 border-t-teal-600 rounded-full animate-spin" />
          Verifying your reset link…
        </div>
      </AuthSplitLayout>
    );
  }

  /* ── Success (brief, before redirect) ── */
  if (status === "done") {
    return (
      <AuthSplitLayout>
        <h1 className="font-display font-bold text-3xl text-gray-900 mb-2">
          Password updated
        </h1>
        <p className="text-gray-500 text-sm" role="status">
          Taking you to sign in…
        </p>
      </AuthSplitLayout>
    );
  }

  /* ── Expired / invalid link ── */
  if (status === "invalid") {
    return (
      <AuthSplitLayout>
        <div className="mb-8">
          <h1 className="font-display font-bold text-3xl text-gray-900 mb-2">
            This reset link has expired
          </h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            Reset links work once and expire after 1 hour. Request a new one to
            continue.
          </p>
        </div>

        <Link
          to="/installer/forgot-password"
          className={`${primaryBtnClass} no-underline`}
        >
          Request a new link
        </Link>

        <p className="text-center text-sm mt-8">
          <Link
            to="/installer/login"
            className="text-teal-700 hover:text-teal-800 font-semibold transition-colors"
          >
            Back to sign in
          </Link>
        </p>
      </AuthSplitLayout>
    );
  }

  /* ── New password form ── */
  return (
    <AuthSplitLayout>
      <div className="mb-8">
        <h1 className="font-display font-bold text-3xl text-gray-900 mb-2">
          Set a new password
        </h1>
        <p className="text-gray-500 text-sm">
          Choose a password you haven't used for this account before.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="new-password" className={labelClass}>
            New password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPw ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="password-hint"
              required
              autoFocus
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide passwords" : "Show passwords"}
              aria-pressed={showPw}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
            >
              {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p id="password-hint" className="text-xs text-gray-400 mt-1.5">
            At least {MIN_LENGTH} characters.
          </p>
        </div>

        <div>
          <label htmlFor="confirm-password" className={labelClass}>
            Confirm password
          </label>
          <input
            id="confirm-password"
            type={showPw ? "text" : "password"}
            name="confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            className={inputClass}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-100 rounded-xl px-4 py-3"
          >
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        <button type="submit" disabled={loading} className={primaryBtnClass}>
          {loading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              Updating…
            </>
          ) : (
            "Update password"
          )}
        </button>
      </form>
    </AuthSplitLayout>
  );
}
