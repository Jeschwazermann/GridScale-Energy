import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import SignupPage from "./SignupPage";
import LoginPage from "./LoginPage";
import ResetPasswordPage from "./ResetPasswordPage";
import ForgotPasswordPage from "./ForgotPasswordPage";
import AuthConfirmPage from "./AuthConfirmPage";
import LeadsPage from "./LeadsPage";
import SettingsPage from "./SettingsPage";

const mocks = vi.hoisted(() => ({
  fetchWorkspace: async () => ({
    data: { plan: "trial", seats: 1, verification: "draft" },
  }),
  billingHistory: async () => ({ data: [] }),
  signUp: vi.fn(),
  signIn: vi.fn(),
  resetPassword: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  refreshProfile: vi.fn(),
  refreshLeads: vi.fn(),
  claimLead: vi.fn(),
  contactLead: vi.fn(),
  convertLead: vi.fn(),
  uploadLogo: vi.fn(),
  updateProfile: vi.fn(),
  query: vi.fn(),
}));
vi.mock("../../contexts/useAuth", () => ({
  useAuth: () => ({
    ...mocks,
    user: { id: "me", email: "me@example.com" },
    profile: { id: "me", company_name: "Green", default_grid_tariff: 125 },
  }),
}));
vi.mock("../../services/installerApi", () => mocks);
vi.mock("../../lib/supabase", () => ({
  supabase: {
    auth: { verifyOtp: mocks.verifyOtp },
    from: () => ({
      select() {
        return this;
      },
      or() {
        return this;
      },
      order() {
        return this;
      },
      range() {
        return this;
      },
      abortSignal: mocks.query,
    }),
  },
}));

beforeEach(() => {
  mocks.query.mockResolvedValue({
    count: 2,
    data: [
      { name: "Ada", id: "a", status: "new", state: "Lagos" },
      { name: "Other", id: "b", status: "claimed", claimed_by: "another" },
    ],
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/installer/signup" element={<SignupPage />} />
        <Route path="/installer/login" element={<LoginPage />} />
        <Route path="/installer/dashboard" element={<p>Dashboard</p>} />
        <Route
          path="/installer/reset-password"
          element={<ResetPasswordPage />}
        />
        <Route
          path="/installer/forgot-password"
          element={<ForgotPasswordPage />}
        />
        <Route path="/auth/confirm" element={<AuthConfirmPage />} />
        <Route path="/installer/settings" element={<SettingsPage />} />
        <Route
          element={<Outlet context={{ refreshLeads: mocks.refreshLeads }} />}
        >
          <Route path="/installer/leads" element={<LeadsPage />} />
          <Route
            path="/installer/customers/c"
            element={<p>Customer record</p>}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

function enter(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it.each([true, false])(
  "handles signup with active session = %s",
  async (active) => {
    mocks.signUp.mockResolvedValue({ session: active ? {} : null });
    mount("/installer/signup");
    enter("Company name", "Company");
    enter("Your name", "Ada");
    enter("Work email", "ada@example.com");
    enter("Password", "Example123");
    enter("Confirm password", "Example123");
    fireEvent.click(screen.getByText("Create account"));
    expect(
      await screen.findByText(active ? "Dashboard" : "Check your email"),
    ).toBeVisible();
  },
);

it("keeps the intended route after sign in", async () => {
  mount({
    pathname: "/installer/login",
    state: { from: { pathname: "/installer/settings" } },
  });
  enter("Email address", "ada@example.com");
  enter("Password", "Example123");
  fireEvent.click(screen.getByText("Sign in"));
  expect(await screen.findByText("Business profile")).toBeVisible();
});

it("carries the email into the reset form and starts a resend cooldown", async () => {
  mount("/installer/login");
  enter("Email address", "ada@example.com");
  fireEvent.click(screen.getByText("Forgot password?"));
  fireEvent.click(screen.getByText("Send reset link"));
  expect(await screen.findByText(/Resend link in/)).toBeDisabled();
  expect(mocks.resetPassword).toHaveBeenCalledWith("ada@example.com");
});

it("routes a recovery token to password update and ends the recovery session", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: null });
  mount("/auth/confirm?token_hash=test&type=recovery");
  await screen.findByText("Set a new password");
  enter("New password", "Example123");
  enter("Confirm password", "Example123");
  fireEvent.click(screen.getByText("Update password"));
  expect(await screen.findByText(/Password updated. Sign in/)).toBeVisible();
  expect(mocks.signOut).toHaveBeenCalledOnce();
});

it("claims an available lead and converts it from the owned stage", async () => {
  mocks.convertLead.mockResolvedValue({ data: { customerId: "c" } });
  mount("/installer/leads");
  fireEvent.click(await screen.findByText("Claim lead"));
  fireEvent.click(await screen.findByText("Convert to customer"));
  expect(screen.queryByText("Other")).toBeNull();
  expect(await screen.findByText("Customer record")).toBeVisible();
  expect(mocks.claimLead).toHaveBeenCalledWith("a");
  expect(mocks.convertLead).toHaveBeenCalledWith("a");
  expect(mocks.refreshLeads).toHaveBeenCalledOnce();
});

it("reports a claim conflict and refreshes the available list", async () => {
  mocks.claimLead.mockRejectedValue({ response: { status: 409 } });
  mount("/installer/leads");
  const claim = await screen.findByText("Claim lead");
  mocks.query.mockResolvedValue({ data: [], count: 0 });
  fireEvent.click(claim);
  expect(await screen.findByText("No new quote requests")).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("no longer available");
});

it("saves numeric defaults and preserves the read-only account email", async () => {
  mount("/installer/settings");
  enter("Fuel price (₦/litre)", "880.5");
  fireEvent.click(screen.getByText("Save changes"));
  expect(await screen.findByText("Settings saved")).toBeVisible();
  expect(mocks.updateProfile).toHaveBeenCalledWith(
    expect.objectContaining({
      defaultGridTariff: 125,
      defaultFuelPrice: 880.5,
      companyName: "Green",
    }),
  );
  expect(screen.getByLabelText("Account email")).toHaveAttribute("readonly");
});

it("allows logo upload retry after the server rejects a file", async () => {
  mocks.uploadLogo.mockRejectedValue(new Error("Offline"));
  mount("/installer/settings");
  const file = new File(["mock"], "logo.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText("Company logo file"), {
    target: { files: [file] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("logo update");
  expect(screen.getByText("Upload logo")).toBeEnabled();
});

it("records initial contact without converting a customer", async () => {
  mocks.claimLead.mockResolvedValue({
    data: { claimed_at: new Date().toISOString() },
  });
  mocks.contactLead.mockResolvedValue({
    data: { contacted_at: new Date().toISOString() },
  });
  mount("/installer/leads");
  fireEvent.click(await screen.findByText("Claim lead"));
  fireEvent.click(await screen.findByText("Mark contacted"));
  expect(await screen.findByText("Contact recorded")).toBeVisible();
  expect(mocks.contactLead).toHaveBeenCalledWith("a");
  expect(mocks.convertLead).not.toHaveBeenCalled();
});
