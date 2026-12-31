import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useOutletContext,
} from "react-router-dom";
import InstallerLayout from "./installer";

const { query, signOut } = vi.hoisted(() => ({
  query: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("../services/installerApi", () => ({
  fetchWorkspace: async () => ({
    data: { plan: "trial", expires: "2099-01-01" },
  }),
}));
vi.mock("../lib/supabase", () => ({
  supabase: { from: () => ({ select: () => ({ is: query }) }) },
}));
vi.mock("../contexts/useAuth", () => ({
  useAuth: () => ({ user: { id: "1", email: "test@example.com" }, signOut }),
}));

function Page() {
  const { refreshLeads } = useOutletContext();
  return <button onClick={refreshLeads}>Refresh count</button>;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  query.mockResolvedValue({ count: 3 });
  render(
    <MemoryRouter
      initialEntries={["/installer/customers/42/quotation-builder"]}
    >
      <Routes>
        <Route path="/installer/login" element={<p>Login</p>} />
        <Route element={<InstallerLayout />}>
          <Route path="/installer/*" element={<Page />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("preserves the shell and highlights Customers on nested routes", async () => {
  const sidebar = screen.getByRole("navigation", { name: "Workspace" });
  const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
  expect(within(sidebar).getByText("Customers")).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(within(crumbs).getByText("Customer details")).toHaveAttribute(
    "href",
    "/installer/customers/42",
  );
  fireEvent.click(within(sidebar).getByText("Dashboard"));
  expect(await within(crumbs).findByText("Dashboard")).toBeVisible();
  expect(sidebar).toBeInTheDocument();
});

it("refreshes the available lead badge after a claim", async () => {
  const nav = within(
    screen.getByRole("navigation", { name: "Quick navigation" }),
  );
  expect(await nav.findByText("3")).toBeInTheDocument();
  query.mockResolvedValue({ count: 2 });
  fireEvent.click(screen.getByText("Refresh count"));
  expect(await nav.findByText("2")).toBeInTheDocument();
});

it("closes the drawer when a destination is selected", async () => {
  const drawer = screen.getByRole("dialog", { hidden: true });
  drawer.showModal = () => {
    drawer.open = true;
  };
  drawer.close = () => {
    drawer.open = false;
  };
  fireEvent.click(screen.getByLabelText("Open navigation"));
  expect(drawer.open).toBe(true);
  fireEvent.click(within(drawer).getByText("Settings"));
  expect(drawer.open).toBe(false);
  expect(
    await within(screen.getByLabelText("Breadcrumb")).findByText("Settings"),
  ).toBeVisible();
});

it("dismisses account controls with Escape and routes to login on sign out", async () => {
  const toggle = screen.getByLabelText(/Account for/);
  fireEvent.click(toggle);
  fireEvent.keyDown(toggle, { key: "Escape" });
  expect(toggle).toHaveFocus();
  expect(toggle.parentElement.open).toBe(false);
  fireEvent.click(toggle);
  fireEvent.click(screen.getByText("Sign out"));
  expect(await screen.findByText("Login")).toBeVisible();
  expect(signOut).toHaveBeenCalledOnce();
});
