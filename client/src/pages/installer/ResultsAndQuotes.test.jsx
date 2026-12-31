import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import QuotationBuilderPage from "./QuotationBuilderPage";
import AssessmentTab from "../../components/installer/customers/AssessmentTab";
import SizingTab from "../../components/installer/customers/SizingTab";
import { previewCashflow } from "../../components/installer/cashflowPreview";

const { createQuotation, fetchQuotationPdf } = vi.hoisted(() => ({
  createQuotation: vi.fn(),
  fetchQuotationPdf: vi.fn(),
}));
vi.mock("../../services/installerApi", () => ({
  createQuotation,
  fetchQuotationPdf,
}));
vi.mock("../../contexts/useAuth", () => ({
  useAuth: () => ({ user: { id: "installer" } }),
}));
vi.mock("../../lib/supabase", () => ({
  supabase: {
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      single: async () => ({
        data: {
          id: "c",
          name: "Ada",
          assessments: [{ id: "a" }],
          quotations: [],
        },
      }),
    }),
  },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it("shows a cost premium instead of treating negative savings as a benefit", () => {
  render(
    <AssessmentTab
      selectedAssessment={{}}
      lifespan={15}
      assessmentResult={{
        grid: { annualCost: 1200 },
        generator: { annualCost: 2400 },
        solar: { annualCost: 4800 },
        comparison: {
          savingsPerYear: -1200,
          solarInsight: "Check installation cost.",
        },
      }}
    />,
  );
  expect(screen.getByText("Annual extra cost")).toBeVisible();
  expect(screen.getByText("₦3,600")).toBeVisible();
  fireEvent.click(screen.getByText("Monthly"));
  expect(screen.getByText("Monthly extra cost")).toBeVisible();
  expect(screen.getByText("₦100")).toBeVisible();
  expect(screen.getByText("Check installation cost.")).toBeVisible();
});

it("uses the sizing benchmark and links to quotation preparation", () => {
  const setActiveTab = vi.fn();
  render(
    <SizingTab
      effectiveDailyKWh={12}
      setActiveTab={setActiveTab}
      displaySizing={{
        panels: { totalKwp: 3.2 },
        estimatedCapex: { total: 2000000 },
      }}
    />,
  );
  expect(screen.getByText("3.2 kWp")).toBeVisible();
  expect(screen.getByText("₦2,000,000")).toBeVisible();
  fireEvent.click(screen.getByText("Prepare quotation"));
  expect(setActiveTab).toHaveBeenCalledWith("quotation");
});

it("previews only diesel escalation and restores the exact original series", () => {
  const rows = [
    {
      annualDieselCost: 100,
      cumulativeBaselineCost: 140,
      cumulativeSolarCost: 300,
      cumulativeSavings: -160,
    },
    {
      annualDieselCost: 110,
      cumulativeBaselineCost: 300,
      cumulativeSolarCost: 321,
      cumulativeSavings: -21,
      cumulativeLoanCost: 222,
    },
  ];
  expect(previewCashflow(rows, 20, 10)[1]).toEqual({
    ...rows[1],
    cumulativeBaselineCost: 310,
    cumulativeSavings: -11,
  });
  expect(previewCashflow(rows, 10, 10)).toBe(rows);
  expect(rows[1].cumulativeSavings).toBe(-21);
});

it("retains edits after a failed save and downloads only a saved quotation", async () => {
  render(
    <MemoryRouter initialEntries={["/installer/customers/c/quotation-builder"]}>
      <Routes>
        <Route
          path="/installer/customers/:id/quotation-builder"
          element={<QuotationBuilderPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText("1kVA Inverter"));
  fireEvent.change(screen.getByLabelText("Qty"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Unit price (₦)"), {
    target: { value: "100000" },
  });
  expect(screen.getByText("₦215,000")).toBeVisible();
  const pdf = screen.getByRole("button", { name: "Download PDF" });
  expect(pdf).toBeDisabled();
  createQuotation
    .mockRejectedValueOnce(new Error("Offline"))
    .mockImplementationOnce(async (payload) => ({
      data: { id: "abc123", line_items: payload.lineItems },
    }));
  fireEvent.click(screen.getByText("Save quotation"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save");
  fireEvent.click(screen.getByText("Save quotation"));
  expect(await screen.findByText("Saved")).toBeVisible();
  expect(createQuotation).toHaveBeenCalledWith(
    expect.objectContaining({
      assessmentId: "a",
      lineItems: [expect.objectContaining({ quantity: 2, unitPrice: 100000 })],
    }),
  );
  expect(pdf).toBeEnabled();
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL() {
        return "blob:quotation";
      }
      static revokeObjectURL() {}
    },
  );
  fetchQuotationPdf.mockResolvedValue({
    data: new Blob(["mock"], { type: "application/pdf" }),
  });
  fireEvent.click(pdf);
  await screen.findByText("Download PDF");
  expect(fetchQuotationPdf).toHaveBeenCalledWith("abc123");
  expect(click).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByLabelText("Payment terms"), {
    target: { value: "On completion" },
  });
  expect(pdf).toBeDisabled();
});

it("imports only the selling fields from a linked engineering study", async () => {
  const study = {
    name: "Essential",
    lines: [
      { description: "PV modules", quantity: 4, unitPrice: 50000, cost: 1000 },
    ],
  };
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: "/installer/customers/c/quotation-builder",
          state: { assessmentId: "a", study },
        },
      ]}
    >
      <Routes>
        <Route
          path="/installer/customers/:id/quotation-builder"
          element={<QuotationBuilderPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText("Import design BOQ"));
  expect(screen.getByText("₦215,000")).toBeVisible();
  createQuotation.mockImplementationOnce(async (payload) => ({
    data: { id: "quote", line_items: payload.lineItems },
  }));
  fireEvent.click(screen.getByText("Save quotation"));
  expect(await screen.findByText("Saved")).toBeVisible();
  expect(createQuotation.mock.calls[0][0].lineItems).toEqual([
    {
      id: expect.any(Number),
      description: "PV modules",
      quantity: 4,
      unitPrice: 50000,
    },
  ]);
});
