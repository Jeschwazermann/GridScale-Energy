import { BatteryCharging, Cpu, Sun, ArrowRight } from "lucide-react";
import { lazy, Suspense } from "react";
import { Button, Card, EmptyState, ErrorState, Skeleton } from "../ui";
import {
  formatCapacity,
  formatEnergy,
  formatNaira,
} from "../../../utils/formatters";

const CashflowChart = lazy(() =>
  import("../CashflowChart").then((module) => ({
    default: module.CashflowChart,
  })),
);

const sources = {
  address: "Site location",
  lga: "Local area",
  fallback: "Regional average",
};

export default function SizingTab({
  effectiveDailyKWh,
  sizingLoading,
  sizingError,
  displaySizing,
  setActiveTab,
  cashflowLoading,
  cashflowError,
  displayCashflow,
  cashflowScenarios,
  settings,
}) {
  if (!effectiveDailyKWh)
    return (
      <Card>
        <EmptyState title="Run an assessment to size this system" />
      </Card>
    );
  if (sizingError) return <ErrorState>{sizingError}</ErrorState>;
  if (sizingLoading || !displaySizing)
    return (
      <div role="status">
        Calculating system size…
        <Skeleton className="mt-3 h-40" />
      </div>
    );
  const {
    inverter,
    panels,
    battery,
    irradiance,
    estimatedCapex: costs,
  } = displaySizing;
  if (
    inverter?.exceedsRange ||
    (inverter?.sizeKva >= 20 &&
      inverter.continuousPeakKw * 1.875 > inverter.sizeKva)
  ) {
    return (
      <ErrorState>
        Demand exceeds the standard inverter range. Request an engineered design
        before quoting.
      </ErrorState>
    );
  }
  return (
    <div className="space-y-5">
      <Card>
        <h2 className="ui-title">Recommended system</h2>
        <p className="mt-2 text-sm text-gray-500">
          {formatEnergy(effectiveDailyKWh, "kWh/day")} sizing demand
          {irradiance &&
            ` · ${irradiance.peakSunHours} peak sun hours · ${sources[irradiance.source] ?? sources.fallback}`}
        </p>
        <div className="mt-5 grid gap-3 lg:grid-cols-3">
          {[
            [
              Sun,
              "Solar array",
              formatCapacity(panels?.totalKwp),
              panels?.label,
            ],
            [
              Cpu,
              "Inverter",
              formatEnergy(inverter?.sizeKva, "kVA"),
              inverter?.label,
            ],
            [
              BatteryCharging,
              "Battery bank",
              formatEnergy(battery?.totalKwh),
              battery?.label,
            ],
          ].map(([Icon, label, value, detail]) => (
            <div
              key={label}
              className="rounded-xl bg-teal-50 p-4 text-teal-900"
            >
              <p className="flex items-center gap-2 font-medium">
                <Icon size={17} />
                {label}
              </p>
              <p className="mt-4 text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs">{detail}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="ui-title">Estimated installation cost</h2>
          <p className="ui-metric mt-2">{formatNaira(costs?.total)}</p>
          <p className="ui-caption mt-2 mb-5">
            Benchmark prices. Confirm supplier costs in the quotation.
          </p>
          <Button onClick={() => setActiveTab("quotation")}>
            Prepare quotation <ArrowRight size={16} />
          </Button>
        </div>
        {costs && (
          <dl className="divide-y divide-gray-100">
            {[
              ["Panels", costs.panelCost],
              ["Inverter", costs.inverterCost],
              ["Batteries", costs.batteryCost],
              ["Cabling, mounting and protection", costs.bosCost],
              ["Installation", costs.installationCost],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex flex-wrap justify-between gap-2 py-2"
              >
                <dt className="text-gray-500">{label}</dt>
                <dd className="font-medium">{formatNaira(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>
      {cashflowLoading && (
        <div role="status">
          Calculating cashflow…
          <Skeleton className="mt-3 h-48" />
        </div>
      )}
      {cashflowError && <ErrorState>{cashflowError}</ErrorState>}
      {displayCashflow && !cashflowLoading && (
        <Suspense fallback={<Skeleton className="h-72" />}>
          <CashflowChart
            projection={displayCashflow}
            scenarios={cashflowScenarios}
            settings={settings}
          />
        </Suspense>
      )}
    </div>
  );
}
