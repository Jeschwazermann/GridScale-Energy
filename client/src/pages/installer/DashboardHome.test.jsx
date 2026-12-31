import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import DashboardHome from "./DashboardHome";
import { assessmentMonths } from "../../hooks/useInstallerStats";

const { from, claimLead, refreshLeads } = vi.hoisted(() => ({
  from: vi.fn(),
  claimLead: vi.fn(),
  refreshLeads: vi.fn(),
}));
vi.mock("../../lib/supabase", () => ({ supabase: { from } }));
vi.mock("../../contexts/useAuth", () => ({
  useAuth: () => ({
    user: { id: "installer" },
    profile: { contact_name: "Tola A" },
  }),
}));
vi.mock("../../services/installerApi", () => ({ claimLead }));

let rows;
beforeEach(() => {
  rows = {
    customers: [
      {
        id: 5,
        name: "Ayo",
        status: "quoted",
        assessments: [{ results: { comparison: { savingsPerYear: 0 } } }],
      },
      { id: 6, name: "Ada", status: "follow_up" },
    ],
    assessments: [{ created_at: new Date().toISOString() }],
    gs_market_leads: [{ id: 9, name: "Sam" }],
    quotations: [],
  };
  from.mockImplementation((table) => {
    let offset = 0;
    const request = {
      select: () => request,
      eq: () => request,
      gte: () => request,
      is: () => request,
      in: () => request,
      limit: () => request,
      order: () => request,
      range: (start) => {
        offset = start;
        return request;
      },
      abortSignal: async () => ({
        data: rows[table].slice(offset, offset + 1),
        count: rows[table].length,
      }),
    };
    return request;
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount() {
  render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ refreshLeads }} />}>
          <Route path="/" element={<DashboardHome />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

it("starts reporting months at Lagos midnight across the new year", () => {
  const months = assessmentMonths(new Date("2026-12-31T23:00:00Z"));
  expect(months).toHaveLength(6);
  expect(months[0].label).toBe("Aug");
  expect(months[5]).toMatchObject({
    label: "Jan",
    start: "2026-12-31T23:00:00.000Z",
  });
});

it("counts paged customers and distinguishes zero savings from missing assessments", async () => {
  mount();
  expect(screen.getByRole("status")).toHaveTextContent("Loading dashboard");
  const metric = await screen.findByText("Active pipeline");
  expect(metric.parentElement).toHaveTextContent("2");
  expect(screen.getByRole("link", { name: /Ayo/ })).toHaveAttribute(
    "href",
    "/installer/customers/5",
  );
  expect(screen.getByText("₦0")).toBeVisible();
  expect(
    within(screen.getByLabelText("Assessments by month")).getByText("1"),
  ).toBeVisible();
});

it("allows retry without presenting a failed query as zero activity", async () => {
  from.mockImplementationOnce(() => {
    throw new Error("Offline");
  });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn’t refresh",
  );
  expect(screen.queryByText("Total customers")).toBeNull();
  rows.customers = [];
  rows.gs_market_leads = [];
  fireEvent.click(screen.getByText("Retry"));
  expect(await screen.findByText("No customers yet")).toBeVisible();
  expect(screen.getByText("No leads waiting")).toBeVisible();
});

it.each([true, false])(
  "refreshes the dashboard and shell after a claim, success=%s",
  async (success) => {
    mount();
    const button = await screen.findByRole("button", {
      name: "Claim lead for Sam",
    });
    rows.gs_market_leads = [];
    if (!success)
      claimLead.mockRejectedValueOnce({ response: { status: 409 } });
    fireEvent.click(button);
    expect(await screen.findByText("No leads waiting")).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      success ? "You claimed Sam" : "no longer available",
    );
    expect(claimLead).toHaveBeenCalledWith(9);
    expect(refreshLeads).toHaveBeenCalledOnce();
  },
);
