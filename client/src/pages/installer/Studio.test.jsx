import { it, vi, expect, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Studio from "./Studio";
import { studio } from "../../services/installerApi";
import {
  design,
  parameters,
  loadFields,
} from "../../../../server/services/design.js";
import { seed, fields } from "../../../../server/services/equipment.js";
vi.mock("../../services/installerApi", () => ({
  studio: {
    update: vi.fn(),
    library: vi.fn(),
    history: vi.fn(),
    calculate: vi.fn(),
  },
}));
afterEach(cleanup);
it("takes an assessment through the study screen with draft-only unpriced results", async () => {
  studio.library.mockResolvedValue({
    data: { models: seed, parameters, loadFields, fields },
  });
  studio.history.mockResolvedValue({ data: [] });
  studio.calculate.mockImplementation(async ({ input, assessmentId }) => ({
    data: {
      snapshot: design(input, seed, { worstMonth: 3.8 }),
      id: "study",
      assessment_id: assessmentId,
    },
  }));
  const state = {
    customer: { name: "Test site", state: "Kano" },
    assessment: {
      id: "assessment",
      appliances: [{ power: 70, units: 2, hours: 8 }],
    },
  };
  render(
    <MemoryRouter initialEntries={[{ pathname: "/", state }]}>
      <Studio />
    </MemoryRouter>,
  );
  expect(await screen.findByDisplayValue("Test site")).toBeVisible();
  fireEvent.click(screen.getByText("Calculate & save revision"));
  expect(await screen.findByText("Engineering report PDF")).toBeEnabled();
  expect(screen.getByText("Customer proposal PDF")).toBeDisabled();
  expect(studio.calculate).toHaveBeenCalledWith(
    expect.objectContaining({ assessmentId: "assessment", save: true }),
  );
  fireEvent.change(screen.getByLabelText("Project"), {
    target: { value: "Next" },
  });
  expect(screen.queryByText("Engineering report PDF")).toBeNull();
});

it("filters sizing models and selects new private equipment without resetting the project", async () => {
  studio.library.mockResolvedValue({
    data: { models: seed, parameters, loadFields, fields },
  });
  studio.history.mockResolvedValue({ data: [] });
  studio.update.mockResolvedValue({ data: { key: "custom" } });
  render(
    <MemoryRouter>
      <Studio />
    </MemoryRouter>,
  );
  const project = await screen.findByLabelText("Project");
  fireEvent.change(project, { target: { value: "Shop" } });
  expect(screen.queryByText(/Unpriced/i)).toBeNull();
  fireEvent.click(screen.getByText(/Jinko JKM575/, { selector: "summary" }));
  fireEvent.change(screen.getByLabelText("PV module brand"), {
    target: { value: "LONGi" },
  });
  fireEvent.change(screen.getByLabelText("Search PV module"), {
    target: { value: "550" },
  });
  expect(screen.queryByText(/CS6W-550/)).toBeNull();
  fireEvent.click(screen.getByText(/LONGi LR5-72HPH-550/));
  fireEvent.click(screen.getByText("+ Add custom equipment"));
  const form = screen.getByText("Add model").closest("form");
  const module = seed.find((m) => m.ready && m.kind === "module");
  for (const [name, value] of Object.entries({
    ...module.specs,
    name: "Example X",
    source: module.source,
  }))
    fireEvent.change(form.elements.namedItem(name), { target: { value } });
  fireEvent.submit(form);
  expect(
    await screen.findByText(/Example X .*Private/, { selector: "summary" }),
  ).toBeVisible();
  expect(project).toHaveValue("Shop");
  expect(studio.update).toHaveBeenCalledWith(
    false,
    expect.objectContaining({ action: "create" }),
  );
});
