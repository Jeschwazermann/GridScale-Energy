import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button, Card, DataTable, EmptyState } from "../ui";
import { formatEnergy, formatNaira } from "../../../utils/formatters";

function CostComparison({ result, lifespan }) {
  const [monthly, setMonthly] = useState(false);
  const { grid, generator, solar, energy, comparison = {} } = result;
  const baseline =
    comparison.currentReality ??
    (grid && generator
      ? grid.annualCost + generator.annualCost
      : (grid?.annualCost ?? generator?.annualCost));
  const maximum = Math.max(baseline || 0, solar?.annualCost || 0, 1);
  const cost = (value) =>
    formatNaira(value == null ? null : value / (monthly ? 12 : 1));
  const { paybackYears, savingsPerYear, solarInsight, breakEvenCapex } =
    comparison;
  const current =
    comparison.comparedAgainst ||
    (grid && generator ? "Grid + generator" : grid ? "Grid" : "Generator");

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ui-title">Energy cost comparison</h2>
        <div
          role="group"
          aria-label="Cost period"
          className="rounded-xl bg-gray-100 p-1"
        >
          {["Annual", "Monthly"].map((label, index) => (
            <button
              key={label}
              aria-pressed={monthly === Boolean(index)}
              onClick={() => setMonthly(Boolean(index))}
              className="cursor-pointer rounded-lg px-4 py-2 text-xs font-medium aria-pressed:bg-white aria-pressed:text-teal-700 aria-pressed:shadow-sm"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {[
        [current, baseline, "bg-(--solar)"],
        ["Solar", solar?.annualCost, "bg-teal-600"],
      ].map(([label, amount, color]) => (
        <div key={label}>
          <div className="mb-2 flex flex-wrap justify-between gap-2 font-medium">
            <span>{label}</span>
            <span>{cost(amount)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full ${color}`}
              style={{ width: `${(100 * (amount || 0)) / maximum}%` }}
            />
          </div>
          {label === current && grid && generator && (
            <p className="ui-caption mt-2">
              Grid {cost(grid.annualCost)} · Generator{" "}
              {cost(generator.annualCost)}
            </p>
          )}
        </div>
      ))}
      <p className="ui-caption">
        Solar includes installation spread over {lifespan} years and estimated
        running costs.
      </p>
      <dl className="grid gap-4 border-t border-gray-100 pt-5 sm:grid-cols-3">
        {[
          [
            `${monthly ? "Monthly" : "Annual"} ${savingsPerYear < 0 ? "extra cost" : "savings"}`,
            cost(savingsPerYear == null ? null : Math.abs(savingsPerYear)),
          ],
          [
            "Simple payback",
            paybackYears != null
              ? `${Number(paybackYears).toFixed(1)} years`
              : "—",
          ],
          ["Annual usage", formatEnergy(energy?.annualKWh)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="ui-caption">{label}</dt>
            <dd className="mt-1 text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {solarInsight && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
          {solarInsight}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-teal-700">
          Cost assumptions
        </summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            ["Initial investment", solar?.breakdown?.capex],
            ["Annualised investment", solar?.breakdown?.annualizedCapex],
            ["Annual maintenance", solar?.breakdown?.annualOandM],
            [
              "Annual battery provision",
              solar?.breakdown?.annualBatteryReplacement,
            ],
            ["Break-even investment", breakEvenCapex],
            ["Net present value at 15%", comparison.npv],
          ]
            .filter(([, value]) => value != null)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="ui-caption">{label}</dt>
                <dd>{formatNaira(value)}</dd>
              </div>
            ))}
        </dl>
      </details>
    </Card>
  );
}

export default function AssessmentTab({
  customer,
  selectedAssessment,
  assessmentResult,
  lifespan,
  onSize,
}) {
  const rows = selectedAssessment?.appliances ?? [];
  if (!selectedAssessment)
    return (
      <Card>
        <EmptyState
          title="No assessments yet"
          description="Compare current energy costs with a solar installation."
          action={
            <Button
              as={Link}
              to="/installer/new-assessment"
              state={{ customerId: customer.id, customerName: customer.name }}
            >
              Run assessment
            </Button>
          }
        />
      </Card>
    );
  return (
    <div className="space-y-5">
      {selectedAssessment.settings?.source === "consumer_calculator" && (
        <p className="rounded-xl bg-blue-50 p-4 text-blue-900">
          Submitted through the public calculator. Start a new assessment to
          capture appliance details.
        </p>
      )}
      {assessmentResult?.solar ? (
        <CostComparison result={assessmentResult} lifespan={lifespan} />
      ) : (
        <Card>Cost comparison unavailable for this assessment.</Card>
      )}
      {!!rows.length && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="ui-title">Appliance load</h2>
            <span className="text-gray-500">
              {formatEnergy(
                rows.reduce((sum, row) => sum + row.power * row.units, 0),
                "W",
              )}{" "}
              connected
            </span>
          </div>
          <DataTable caption="Appliance usage">
            <thead>
              <tr>
                {["Appliance", "Power", "Daily use", "Units"].map((title) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  <td>{row.name || `Appliance ${i + 1}`}</td>
                  <td>{row.power} W</td>
                  <td>{row.hours} h</td>
                  <td>{row.units}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Card>
      )}
      {assessmentResult?.energy?.effectiveDailyKWh > 0 && (
        <Button onClick={onSize}>
          View system sizing <ArrowRight size={16} />
        </Button>
      )}
    </div>
  );
}
