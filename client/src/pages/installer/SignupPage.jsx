import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle } from "lucide-react";
import { Button, Input, ErrorState } from "../../components/installer/ui";
import PasswordField from "./PasswordField";
import AuthSplitLayout from "./AuthSplitLayout";
import { useAuth } from "../../contexts/useAuth";

export default function SignupPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: "",
    contactName: "",
    email: "",
    password: "",
    confirmPw: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleChange = (e) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  /* Password strength indicator */
  const pwStrength = (() => {
    const p = form.password;
    if (p.length === 0) return null;
    if (p.length < 6)
      return { label: "Too short", color: "bg-red-400", width: "25%" };
    if (p.length < 8)
      return { label: "Weak", color: "bg-orange-400", width: "50%" };
    if (!/[0-9]/.test(p) || !/[A-Z]/.test(p))
      return { label: "Fair", color: "bg-yellow-400", width: "75%" };
    return { label: "Strong", color: "bg-teal-500", width: "100%" };
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (form.password !== form.confirmPw)
      return setError("Passwords do not match.");
    if (form.password.length < 6)
      return setError("Password must be at least 6 characters.");

    setLoading(true);
    try {
      const data = await signUp({
        email: form.email,
        password: form.password,
        companyName: form.companyName,
        contactName: form.contactName,
      });
      if (data?.session) navigate("/installer/dashboard", { replace: true });
      else setSuccess(true);
    } catch (err) {
      setError(err.message || "Signup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      {success ? (
        <div role="status" className="space-y-4">
          <CheckCircle size={34} className="text-teal-700" />
          <h1>Check your email</h1>
          <p className="wrap-anywhere text-gray-500">
            Open the confirmation link sent to {form.email} to activate your
            installer account.
          </p>
          <Button as={Link} to="/installer/login">
            Back to sign in
          </Button>
        </div>
      ) : (
        <>
          <h1>Create your account</h1>
          <p className="mt-2 mb-6 text-gray-500">
            Set up your installer workspace.
          </p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Company name"
              name="companyName"
              autoComplete="organization"
              required
              value={form.companyName}
              onChange={handleChange}
            />
            <Input
              label="Your name"
              name="contactName"
              autoComplete="name"
              required
              value={form.contactName}
              onChange={handleChange}
            />
            <Input
              label="Work email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={handleChange}
            />
            <PasswordField
              name="password"
              value={form.password}
              autoComplete="new-password"
              onChange={handleChange}
              hint="At least 6 characters."
            />
            {pwStrength && (
              <div className="flex items-center gap-3">
                <div className="h-1 flex-1 rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full ${pwStrength.color}`}
                    style={{ width: pwStrength.width }}
                  />
                </div>
                <span className="ui-caption">{pwStrength.label}</span>
              </div>
            )}
            <PasswordField
              label="Confirm password"
              name="confirmPw"
              autoComplete="new-password"
              value={form.confirmPw}
              onChange={handleChange}
            />
            {error && <ErrorState>{error}</ErrorState>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Creating account…" : "Create account"}
              <ArrowRight size={17} />
            </Button>
          </form>
          <p className="mt-6 text-center text-gray-500">
            Already registered?{" "}
            <Link
              to="/installer/login"
              className="font-semibold text-teal-700 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </>
      )}
    </AuthSplitLayout>
  );
}
