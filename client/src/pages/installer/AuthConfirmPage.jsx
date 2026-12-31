import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthSplitLayout from "./AuthSplitLayout";
import { Button } from "../../components/installer/ui";
import { supabase } from "../../lib/supabase";

/* Landing page for the confirmation link in the signup email:
   https://gridscaleafrica.com/auth/confirm?token_hash=...&type=email

   Keeping the link on our own domain (instead of *.supabase.co) makes the
   email look consistent to spam filters, and because the token is only
   consumed when this page runs JavaScript, email link scanners (Outlook
   Safe Links etc.) can't "use up" the link before the person clicks it. */
export default function AuthConfirmPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [verifyError, setVerifyError] = useState(null);

  const token_hash = params.get("token_hash");
  const type = params.get("type") || "email";

  // Derived during render, so no setState is needed inside the effect.
  const error = !token_hash
    ? "This confirmation link is missing its token."
    : verifyError;

  // React StrictMode runs effects twice in dev. The token is single-use,
  // so a second verifyOtp call would fail. Guard against it.
  const started = useRef(false);

  useEffect(() => {
    if (!token_hash || started.current) return;
    started.current = true;

    supabase.auth
      .verifyOtp({ type, token_hash })
      .then(({ error }) => {
        if (error) {
          setVerifyError(
            error.message?.toLowerCase().includes("expired")
              ? "This confirmation link has expired."
              : "This confirmation link is invalid or has already been used.",
          );
          return;
        }
        // Session is now active; AuthContext will create the installer
        // profile from the signup metadata on the SIGNED_IN event.
        navigate(
          type === "recovery"
            ? "/installer/reset-password"
            : "/installer/dashboard",
          { replace: true },
        );
      })
      .catch(() =>
        setVerifyError(
          "Couldn’t verify this link. Check your connection and try again.",
        ),
      );
  }, [token_hash, type, navigate]);

  return (
    <AuthSplitLayout>
      {error ? (
        <div role="alert" className="space-y-4">
          <h1>Link unavailable</h1>
          <p className="text-gray-500">{error}</p>
          <Button
            as={Link}
            to={
              type === "recovery"
                ? "/installer/forgot-password"
                : "/installer/login"
            }
          >
            {type === "recovery" ? "Request a new link" : "Go to sign in"}
          </Button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-3 font-medium">
          <span className="size-6 animate-spin rounded-full border-2 border-teal-100 border-t-teal-700" />
          Verifying your link…
        </p>
      )}
    </AuthSplitLayout>
  );
}
