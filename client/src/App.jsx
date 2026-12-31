import { lazy, Suspense, useEffect } from "react";
import {
  Navigate,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { supabase } from "./lib/supabase";
import { AuthProvider } from "./contexts/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";

import ErrorBoundary from "./components/ErrorBoundary";

const InstallerLayout = lazy(() => import("./layouts/installer"));
const BillingPage = lazy(() => import("./pages/Billing"));
const ProposalPage = lazy(() => import("./pages/ProposalPage"));
const LandingPage = lazy(() => import("./pages/LandingPage"));
const CalculatorPage = lazy(() => import("./pages/CalculatorPage"));
const ResultsPage = lazy(() => import("./pages/ResultsPage"));

const AuthConfirmPage = lazy(
  () => import("./pages/installer/AuthConfirmPage.jsx"),
);
const LoginPage = lazy(() => import("./pages/installer/LoginPage"));
const SignupPage = lazy(() => import("./pages/installer/SignupPage"));
const ForgotPasswordPage = lazy(
  () => import("./pages/installer/ForgotPasswordPage"),
);
const ResetPasswordPage = lazy(
  () => import("./pages/installer/ResetPasswordPage"),
);
const Engineering = lazy(() => import("./pages/installer/Engineering"));
const DashboardHome = lazy(() => import("./pages/installer/DashboardHome"));
const CustomerList = lazy(() => import("./pages/installer/CustomerList"));
const CustomerDetail = lazy(() => import("./pages/installer/CustomerDetail"));
const QuotationBuilderPage = lazy(
  () => import("./pages/installer/QuotationBuilderPage"),
);
const NewAssessment = lazy(
  () => import("./pages/installer/new-assessment/NewAssessment"),
);
const AdminPage = lazy(() => import("./pages/admin/AdminPage"));
const VerificationPage = lazy(
  () => import("./pages/installer/VerificationPage"),
);
const LeadsPage = lazy(() => import("./pages/installer/LeadsPage"));
const SettingsPage = lazy(() => import("./pages/installer/SettingsPage"));

/* Handles Supabase auth redirect errors (e.g. expired confirmation link)
   that come back as URL hash params like #error=access_denied&error_code=otp_expired */
function AuthRedirectHandler() {
  const navigate = useNavigate();
  const location = useLocation(); // eslint-disable-line no-unused-vars

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;

    const params = new URLSearchParams(hash.replace("#", ""));
    const error = params.get("error");
    const errorCode = params.get("error_code");
    const errorDesc = params.get("error_description");

    if (error) {
      window.history.replaceState(null, "", window.location.pathname);

      if (errorCode === "otp_expired") {
        navigate("/installer/login", {
          state: {
            authError:
              "Your confirmation link has expired. Please sign in or request a new link.",
          },
        });
      } else {
        navigate("/installer/login", {
          state: {
            authError: errorDesc || "Authentication failed. Please try again.",
          },
        });
      }
    }
  }, [navigate]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        navigate("/installer/reset-password", {
          replace: true,
        });
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <AuthRedirectHandler />
      <Suspense
        fallback={
          <p role="status" className="p-6">
            Loading page…
          </p>
        }
      >
        <Routes>
          {/* ── Consumer ── */}
          <Route path="/reports" element={<BillingPage />} />
          <Route path="/payment-result" element={<BillingPage />} />
          <Route path="/proposal" element={<ProposalPage />} />
          <Route path="/" element={<LandingPage />} />
          <Route path="/calculator" element={<CalculatorPage />} />
          <Route path="/calculator/results" element={<ResultsPage />} />
          {/* ── Installer auth ── */}
          <Route path="/installer/login" element={<LoginPage />} />
          <Route path="/installer/signup" element={<SignupPage />} />
          <Route path="/auth/confirm" element={<AuthConfirmPage />} />
          <Route
            path="/installer/forgot-password"
            element={<ForgotPasswordPage />}
          />
          <Route
            path="/installer/reset-password"
            element={<ResetPasswordPage />}
          />
          <Route
            path="/installer/admin"
            element={<Navigate to="/admin" replace />}
          />
          <Route
            path="/admin/:section?"
            element={
              <ProtectedRoute>
                <ErrorBoundary>
                  <AdminPage />
                </ErrorBoundary>
              </ProtectedRoute>
            }
          />
          {/* ── Installer app (protected + error boundary) ── */}
          <Route
            element={
              <ProtectedRoute>
                <ErrorBoundary>
                  <InstallerLayout />
                </ErrorBoundary>
              </ProtectedRoute>
            }
          >
            <Route path="/installer/dashboard" element={<DashboardHome />} />
            <Route path="/installer/engineering" element={<Engineering />} />
            <Route path="/installer/customers" element={<CustomerList />} />
            <Route
              path="/installer/customers/:id"
              element={<CustomerDetail />}
            />
            <Route
              path="/installer/customers/:id/quotation-builder"
              element={<QuotationBuilderPage />}
            />
            <Route
              path="/installer/new-assessment"
              element={<NewAssessment />}
            />
            <Route
              path="/installer/verification"
              element={<VerificationPage />}
            />
            <Route path="/installer/leads" element={<LeadsPage />} />
            <Route path="/installer/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
