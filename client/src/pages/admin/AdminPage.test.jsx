import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminPage from "./AdminPage";
import ComplaintForm from "../ComplaintForm";

const adminApi = vi.hoisted(() => ({
  overview: vi.fn(),
  records: vi.fn(),
  grant: vi.fn(),
  resolve: vi.fn(),
}));
const verificationApi = vi.hoisted(() => ({ queue: vi.fn() }));
vi.mock("../../services/installerApi", () => ({ adminApi, verificationApi }));
const signOut = vi.hoisted(() => vi.fn());
vi.mock("../../contexts/useAuth", () => ({
  useAuth: () => ({
    user: { id: "admin", email: "admin@example.org" },
    signOut,
  }),
}));
const summary = {
  plans: { trial: 4, solo: 1, team: 0 },
  leads: { total: 12 },
  quotes: { total: 3 },
  gross: 850000,
  comparisons: 100000,
  reports: 150000,
  subscriptions: 600000,
  failures: 1,
  complaints: 1,
};
function mount(url = "/admin") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/:section?" element={<AdminPage />} />
        <Route path="/installer/login" element={<p>Signed out</p>} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => adminApi.overview.mockResolvedValue({ data: summary }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it("blocks private views after an access denial", async () => {
  adminApi.overview.mockRejectedValue({ response: { status: 403 } });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "administrator access required",
  );
  expect(adminApi.records).not.toHaveBeenCalled();
  expect(verificationApi.queue).not.toHaveBeenCalled();
});
it("shows naira, filters failures and keeps review controls hidden for non-reviewers", async () => {
  adminApi.records.mockResolvedValue({
    data: {
      rows: [{ reference: "INV_example", status: "failed", amount: 300000 }],
    },
  });
  mount();
  expect(await screen.findByText("₦8,500")).toBeVisible();
  expect(screen.queryByText("Installer review")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Failed payments/ }));
  expect(await screen.findByText("INV_example")).toBeVisible();
  expect(screen.getByText("₦3,000")).toBeVisible();
  expect(adminApi.records).toHaveBeenCalledWith(
    expect.objectContaining({ filter: "failed", section: "transactions" }),
  );
});
it("links a customer's payment history by ID and paginates the filtered results", async () => {
  adminApi.records
    .mockResolvedValueOnce({
      data: {
        rows: [{ id: "buyer", name: "Ada", email: "buyer@example.org" }],
      },
    })
    .mockResolvedValue({ data: { rows: [], more: true } });
  mount();
  fireEvent.click(await screen.findByRole("link", { name: "Customers" }));
  fireEvent.click(await screen.findByText("Payment history"));
  fireEvent.click(await screen.findByText("Next"));
  await waitFor(() =>
    expect(adminApi.records).toHaveBeenLastCalledWith(
      expect.objectContaining({
        section: "transactions",
        page: 1,
        consumer: "buyer",
      }),
    ),
  );
});
it("restricts the complaint review to its installer and records a separate resolution", async () => {
  adminApi.overview.mockResolvedValue({ data: { ...summary, reviewer: true } });
  adminApi.records
    .mockResolvedValueOnce({
      data: {
        rows: [
          {
            id: "c",
            verification: "approved",
            workspace_id: "linked",
            message: "Late installation",
          },
        ],
      },
    })
    .mockResolvedValue({ data: { rows: [] } });
  verificationApi.queue.mockResolvedValue({ data: [] });
  mount();
  fireEvent.click(await screen.findByRole("link", { name: "Complaints" }));
  fireEvent.click(await screen.findByText("Review linked installer"));
  expect(verificationApi.queue).toHaveBeenCalledWith("approved", 0, "linked");
  fireEvent.change(screen.getByLabelText("Internal resolution"), {
    target: { value: "Contacted both parties" },
  });
  fireEvent.click(screen.getByText("Resolve complaint"));
  expect(adminApi.resolve).toHaveBeenCalledWith("c", "Contacted both parties");
  expect(await screen.findByText("No matching records.")).toBeVisible();
});
it("submits a guest complaint using the verified link and chosen subject", async () => {
  const api = {
    post: vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ subject: "lead/1", occurred_at: "2026-12-22" }],
      })
      .mockResolvedValue({}),
  };
  render(<ComplaintForm token="private" api={api} />);
  fireEvent.click(screen.getByText("Report a problem"));
  fireEvent.change(await screen.findByRole("combobox"), {
    target: { value: "lead/1" },
  });
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Installer did not show up." },
  });
  fireEvent.click(screen.getByText("Submit complaint"));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Complaint received",
  );
  expect(api.post).toHaveBeenLastCalledWith("/api/billing/support", {
    token: "private",
    subject: "lead/1",
    message: "Installer did not show up.",
  });
});

it("keeps direct review links private for administrators without reviewer permission", async () => {
  mount("/admin/review");
  expect(
    await screen.findByRole("heading", { name: "Overview" }),
  ).toBeVisible();
  expect(verificationApi.queue).not.toHaveBeenCalled();
});
it("opens marketplace analytics independently of installer navigation", async () => {
  mount("/admin/marketplace");
  expect(await screen.findByText("Local introductions")).toBeVisible();
  expect(screen.getByText("12")).toBeVisible();
  expect(screen.getByRole("link", { name: "Marketplace" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.queryByText("Engineering tools")).toBeNull();
  const menu = screen.getByRole("button", { name: "Administration menu" });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Signed out")).toBeVisible();
  expect(signOut).toHaveBeenCalledOnce();
});
it("loads the requested transaction filter on a direct visit", async () => {
  adminApi.records.mockResolvedValue({ data: { rows: [] } });
  mount("/admin/transactions?status=failed");
  expect(await screen.findByLabelText("Status")).toHaveValue("failed");
  await waitFor(() =>
    expect(adminApi.records).toHaveBeenCalledWith(
      expect.objectContaining({ section: "transactions", filter: "failed" }),
    ),
  );
});

it("issues a time-limited tool grant with an internal reason", async () => {
  vi.stubGlobal("confirm", () => true);
  adminApi.records
    .mockResolvedValueOnce({
      data: {
        rows: [
          {
            id: "owner",
            email: "a@example.org",
            plan: "inactive",
            grantable: true,
            trialEligible: true,
          },
        ],
      },
    })
    .mockResolvedValue({ data: { rows: [] } });
  mount("/admin/access");
  fireEvent.click(await screen.findByText("Grant access"));
  fireEvent.change(screen.getByLabelText("Days to add"), {
    target: { value: "5" },
  });
  fireEvent.change(screen.getByLabelText("Internal reason"), {
    target: { value: "Training" },
  });
  fireEvent.click(screen.getByText("Confirm grant"));
  expect(adminApi.grant).toHaveBeenCalledWith("owner", {
    kind: "trial",
    days: 5,
    reason: "Training",
  });
  expect(await screen.findByText("No matching records.")).toBeVisible();
});
