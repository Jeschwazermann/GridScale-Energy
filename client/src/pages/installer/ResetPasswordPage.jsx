import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PasswordField from "./PasswordField";
import { Button, ErrorState } from "../../components/installer/ui";
import { useAuth } from "../../contexts/useAuth";
import AuthSplitLayout from "./AuthSplitLayout";

const MIN_LENGTH = 8;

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
        <h1 className="mb-2">Password updated</h1>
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
          <h1 className="mb-2">This reset link has expired</h1>
          <p className="text-gray-500 text-sm leading-relaxed">
            Request a new password reset link to continue.
          </p>
        </div>

        <Link to="/installer/forgot-password" className="ui-button w-full">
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
        <h1 className="mb-2">Set a new password</h1>
        <p className="text-gray-500 text-sm">
          Choose a password you haven't used for this account before.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={`At least ${MIN_LENGTH} characters.`}
        />
        <PasswordField
          label="Confirm password"
          name="confirm"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && <ErrorState>{error}</ErrorState>}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Updating…" : "Update password"}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}
