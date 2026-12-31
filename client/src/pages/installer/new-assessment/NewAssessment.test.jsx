import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import NewAssessment from "./NewAssessment";
import {
  assessmentPayload,
  settingsErrors,
  summarize,
} from "./assessmentHelpers";

const { runAssessment } = vi.hoisted(() => ({ runAssessment: vi.fn() }));
vi.mock("../../../services/installerApi", () => ({ runAssessment }));
vi.mock("../../../contexts/useAuth", () => ({
  useAuth: () => ({
    user: { id: "installer" },
    profile: { default_grid_tariff: 225, default_fuel_price: 900 },
  }),
}));
vi.mock("../../../lib/supabase", () => ({
  supabase: {
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return this;
        },
        range() {
          return this;
        },
        abortSignal: async () => ({
          count: 1,
          data: [{ id: "c", name: "Ife", state: "Lagos" }],
        }),
      };
    },
  },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount(customerId) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/", state: { customerId } }]}>
      <Routes>
        <Route path="/" element={<NewAssessment />} />
        <Route
          path="/installer/customers/c"
          element={<p>Customer workspace</p>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const change = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("preselects the customer, preserves edits, retries and submits the existing payload", async () => {
  mount("c");
  expect(await screen.findByRole("radio")).toBeChecked();
  click("Continue");
  change("Appliance name", "Laptop");
  expect(screen.getByLabelText("Power (W)")).toHaveValue(65);
  change("Hours per day", "4");
  change("Quantity", "2");
  expect(screen.getByText("0.52 kWh")).toBeVisible();
  click("Continue");
  fireEvent.click(screen.getByLabelText("Grid"));
  fireEvent.click(screen.getByLabelText("Generator"));
  expect(screen.getByLabelText("Grid tariff (₦/kWh)")).toHaveValue(225);
  expect(screen.getByLabelText("Fuel price (₦/litre)")).toHaveValue(900);
  change("Generator size", "2.5");
  const grid = within(
    screen.getByRole("group", { name: "Grid supply per day" }),
  );
  const gen = within(
    screen.getByRole("group", { name: "Generator use per day" }),
  );
  fireEvent.click(grid.getByText("20h"));
  fireEvent.click(gen.getByText("8h"));
  click("Continue");
  expect(screen.getByText(/Combined supply exceeds/)).toBeVisible();
  fireEvent.click(grid.getByText("16h"));
  click(/Use estimate/);
  change("System lifespan (years)", "20");
  click("Continue");
  click("Edit appliances");
  expect(screen.getByLabelText("Appliance name")).toHaveValue("Laptop");
  click("Continue");
  click("Continue");
  expect(runAssessment).not.toHaveBeenCalled();
  runAssessment
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({});
  click("Run assessment");
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t run");
  click("Run assessment");
  expect(await screen.findByText("Customer workspace")).toBeVisible();
  expect(runAssessment).toHaveBeenLastCalledWith({
    customerId: "c",
    appliances: [{ power: 65, hours: 4, days: 365, units: 2 }],
    capex: 300000,
    lifespan: 20,
    gridHours: 16,
    genHours: 8,
    gridTariff: 225,
    fuelPrice: 900,
    efficiency: 2.5,
  });
});

it("blocks missing customers and invalid rows, and keeps the correct row after removal", async () => {
  mount();
  const customer = await screen.findByRole("radio");
  click("Continue");
  expect(screen.getByRole("alert")).toHaveTextContent("Select or add");
  fireEvent.click(customer);
  click("Continue");
  change("Hours per day", "25");
  click("Continue");
  expect(screen.getByLabelText("Hours per day")).toBeInvalid();
  click("Add appliance");
  fireEvent.change(screen.getAllByLabelText("Appliance name")[1], {
    target: { value: "Fan" },
  });
  click("Remove appliance 1");
  expect(screen.getByLabelText("Appliance name")).toHaveValue("Fan");
});

it("supports generator-only schedules and excludes stale grid prices", () => {
  const settings = {
    grid: false,
    generator: true,
    gridTariff: 225,
    gridHours: 0,
    genHours: 24,
    efficiency: 1.8,
    fuelPrice: 900,
    capex: 500000,
    lifespan: 20,
  };
  expect(settingsErrors(settings)).toEqual({});
  expect(assessmentPayload("c", [], settings)).not.toHaveProperty("gridTariff");
  expect(summarize([{ power: 100, hours: 3, units: 1.5 }]).incomplete).toBe(1);
});
