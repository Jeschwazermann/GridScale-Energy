import { useEffect, useMemo, useRef, useState } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import { Card, DataTable } from "./ui";
import { formatNaira, formatPercent } from "../../utils/formatters";
import { previewCashflow } from "./cashflowPreview";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

const compact = (value) => formatNaira(value, { compact: true });

function CostLines({ rows, loan }) {
  const canvas = useRef(null);
  useEffect(() => {
    const series = [
      ["Grid and generator", "cumulativeBaselineCost", "#b26a08", [6, 4]],
      ["Solar", "cumulativeSolarCost", "#087f65", []],
    ];
    if (loan)
      series.push(["Financed solar", "cumulativeLoanCost", "#6157bd", [2, 3]]);
    const chart = new Chart(canvas.current, {
      type: "line",
      data: {
        labels: rows.map(({ year }) => year),
        datasets: series.map(([label, field, color, borderDash]) => ({
          label,
          data: rows.map((row) => row[field]),
          borderDash,
          borderColor: color,
          backgroundColor: color,
          borderWidth: 2.5,
          pointRadius: 0,
          pointHoverRadius: 4,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 18, padding: 16 } },
          tooltip: {
            callbacks: {
              title: ([point]) => `Year ${point.label}`,
              label: (point) =>
                `${point.dataset.label} · ${formatNaira(point.raw)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxTicksLimit: 8 },
            title: { display: true, text: "Year" },
          },
          y: {
            beginAtZero: true,
            ticks: { callback: compact, maxTicksLimit: 6 },
            grid: { color: "#e2e8e5" },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [rows, loan]);

  return (
    <div className="relative h-80">
      <canvas
        ref={canvas}
        role="img"
        aria-label="Cumulative costs by year. Exact figures are available in the table below."
      />
    </div>
  );
}

export function CashflowChart({ projection, scenarios, settings = {} }) {
  const { yearly, summary, meta = {}, financing } = projection;
  const originalRate = Math.round((meta.dieselEscalation ?? 0) * 10000) / 100;
  const [rate, setRate] = useState(originalRate);
  const rows = useMemo(
    () => previewCashflow(yearly, rate, originalRate),
    [yearly, rate, originalRate],
  );
  const preview = rate !== originalRate;
  const mismatch = [
    [settings?.genHours ?? 0, meta.generatorHoursPerDay],
    [settings?.gridHours, meta.gridHoursPerDay],
    [settings?.gridTariff, meta.gridTariffUsed],
    [settings?.fuelPrice, meta.dieselPriceUsed],
    [settings?.lifespan, yearly.length],
  ].some(
    ([entered, used]) => entered != null && Number(entered) !== Number(used),
  );

  return (
    <Card className="space-y-5">
      <h2 className="ui-title">{yearly.length}-year cashflow projection</h2>
      <p className="text-gray-500">
        The projection models cumulative spending, including upfront costs and
        changes in energy prices. The assessment compares annualised costs.
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [
            "Payback",
            summary.simplePaybackYears == null
              ? "—"
              : `${summary.simplePaybackYears} yr`,
          ],
          [
            "First-year monthly savings",
            compact(summary.monthlyEquivalentSavingYear1),
          ],
          [
            "10-year savings",
            yearly.length >= 10 ? compact(summary.tenYearSavingsNaira) : "—",
          ],
          ["Lifetime savings", compact(summary.lifetimeSavingsNaira)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-gray-50 p-3">
            <dt className="ui-caption">{label}</dt>
            <dd className="mt-2 text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p>
        Return on investment {formatPercent(summary.roiPercent)} · Net present
        value {formatNaira(summary.npvNaira)}
      </p>
      {financing && (
        <p>
          Loan repayment {formatNaira(financing.monthlyRepayment)} per month for{" "}
          {financing.termMonths} months · Crossover year{" "}
          {summary.loanCrossoverYear ?? "—"}
        </p>
      )}
      {mismatch && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          Some projection assumptions differ from the assessment. Review them
          before sharing these figures.
        </p>
      )}
      <details open={mismatch}>
        <summary className="cursor-pointer font-medium text-teal-700">
          Projection assumptions
        </summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {[
            ["Initial investment", formatNaira(meta.capexNaira)],
            ["Daily demand", `${meta.dailyKwhDemand} kWh`],
            ["Grid supply", `${meta.gridHoursPerDay} h/day`],
            ["Generator use", `${meta.generatorHoursPerDay} h/day`],
            ["Grid tariff", `₦${meta.gridTariffUsed}/kWh`],
            ["Diesel price", `${formatNaira(meta.dieselPriceUsed)}/L`],
            [
              "Annual grid price increase",
              formatPercent(meta.gridEscalation * 100),
            ],
            ["Annual diesel price increase", formatPercent(originalRate)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex flex-wrap justify-between gap-1 text-xs"
            >
              <dt>{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <h3 className="font-semibold">
        Cumulative cost {preview && "· Preview"}
      </h3>
      <CostLines rows={rows} loan={Boolean(financing)} />
      {yearly[0]?.annualDieselCost > 0 && (
        <div className="rounded-xl bg-gray-50 p-4">
          <label className="flex flex-wrap items-center gap-3 font-medium">
            Annual diesel price increase
            <input
              aria-label="Diesel price escalation rate"
              type="range"
              min="0"
              max={Math.max(30, originalRate)}
              step="any"
              value={rate}
              onChange={(e) => setRate(Math.round(Number(e.target.value)))}
              className="min-w-0 flex-1 accent-teal-700"
            />
            {formatPercent(rate)}
          </label>
          {preview && (
            <p className="mt-2 text-xs" role="status">
              Preview lifetime savings{" "}
              {formatNaira(rows.at(-1).cumulativeSavings)}. Saved metrics above
              are unchanged.
              <button
                className="ml-2 cursor-pointer underline"
                onClick={() => setRate(originalRate)}
              >
                Reset
              </button>
            </p>
          )}
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-teal-700">
          Yearly figures {preview && "(preview)"}
        </summary>
        <DataTable caption="Cumulative costs and savings">
          <thead>
            <tr>
              <th>Year</th>
              <th>Grid and generator</th>
              <th>Solar</th>
              {financing && <th>With loan</th>}
              <th>Net savings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year}>
                <td>{row.year}</td>
                <td>{formatNaira(row.cumulativeBaselineCost)}</td>
                <td>{formatNaira(row.cumulativeSolarCost)}</td>
                {financing && <td>{formatNaira(row.cumulativeLoanCost)}</td>}
                <td>{formatNaira(row.cumulativeSavings)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </details>
      {!!scenarios?.length && (
        <section>
          <h3 className="mb-3 font-semibold">Payback by diesel price</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {scenarios.map((scenario) => (
              <div key={scenario.label} className="rounded-xl bg-teal-50 p-3">
                <p className="text-xs">
                  {scenario.label} · {formatNaira(scenario.dieselPrice)}/L
                </p>
                <p className="mt-1 font-semibold">
                  {scenario.crossoverYear == null
                    ? "No crossover"
                    : `Year ${scenario.crossoverYear}`}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </Card>
  );
}
