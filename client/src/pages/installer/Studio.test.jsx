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
  studio: { library: vi.fn(), history: vi.fn(), calculate: vi.fn() },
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
