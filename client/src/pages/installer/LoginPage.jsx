import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import { Button, Input, ErrorState } from "../../components/installer/ui";
import PasswordField from "./PasswordField";
import AuthSplitLayout from "./AuthSplitLayout";

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const destination = location.state?.from;
  const from = destination?.pathname
    ? { pathname: destination.pathname, search: destination.search || "" }
    : "/installer/dashboard";
  const authError = location.state?.authError ?? null;
  const notice = location.state?.notice ?? null;

  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleChange = (e) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn({ email: form.email, password: form.password });
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Login failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      <h1>Welcome back</h1>
      <p className="mt-2 mb-7 text-gray-500">
        Sign in to manage your solar projects.
      </p>
      <form onSubmit={handleSubmit} className="space-y-5">
        {authError && <ErrorState>{authError}</ErrorState>}
        {notice && (
          <p role="status" className="rounded-xl bg-teal-50 p-4 text-teal-800">
            {notice}
          </p>
        )}
        <Input
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          value={form.email}
          placeholder="you@company.com"
          required
          onChange={handleChange}
        />
        <PasswordField
          name="password"
          autoComplete="current-password"
          value={form.password}
          onChange={handleChange}
        />
        <div className="text-right">
          <Link
            to="/installer/forgot-password"
            state={{ email: form.email }}
            className="font-medium text-teal-700 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        {error && <ErrorState>{error}</ErrorState>}
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Signing in…" : "Sign in"}
          <ArrowRight size={17} />
        </Button>
      </form>
      <p className="mt-7 text-center text-gray-500">
        New to GridScale?{" "}
        <Link
          to="/installer/signup"
          className="font-semibold text-teal-700 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
