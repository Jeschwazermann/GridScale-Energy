import { useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowRight, Check, Sun } from "lucide-react";
import { useAuth } from "../../../contexts/useAuth";
import { runAssessment } from "../../../services/installerApi";
import { Button, Card, PageHeader } from "../../../components/installer/ui";
import { formatEnergy, formatNaira } from "../../../utils/formatters";
import {
  EMPTY_APPLIANCE,
  assessmentPayload,
  settingsErrors,
  summarize,
} from "./assessmentHelpers";
import CustomerSelector from "./CustomerSelector";
import ApplianceList from "./ApplianceList";
import AssessmentSettings from "./AssessmentSettings";
import AssessmentReview from "./AssessmentReview";

const steps = ["Customer", "Appliances", "Energy sources", "Review"];
const titles = [
  "Choose a customer",
  "Appliance usage",
  "Energy sources and costs",
  "Review assessment",
];

function Summary({ customer, totals, settings }) {
  return (
    <Card className="min-w-0 self-start border-0 bg-(--forest) text-white xl:sticky xl:top-24">
      <h2 className="flex items-center gap-2 font-semibold">
        <Sun className="text-(--solar)" size={19} />
        Energy summary
      </h2>
      <p className="mt-2 truncate text-emerald-100">
        {customer?.name || "No customer selected"}
      </p>
      <div aria-live="polite" className="mt-5 space-y-4">
        <div>
          <p className="text-xs text-emerald-100">Daily consumption</p>
          <p className="ui-metric mt-1 wrap-anywhere">
            {formatEnergy(totals.daily)}
          </p>
        </div>
        <dl className="space-y-3 border-t border-white/20 pt-4">
          {[
            ["Annual use", formatEnergy(totals.annual)],
            ["Appliance units", totals.units],
            ["Estimated cost", formatNaira(totals.suggestion)],
            ["Entered cost", formatNaira(settings.capex)],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-emerald-100">{label}</dt>
              <dd className="font-semibold wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-emerald-100">
        Based on 365 days of use, before system losses.{" "}
        {totals.incomplete > 0 && "Incomplete rows are excluded."}
      </p>
    </Card>
  );
}

export default function NewAssessment() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [step, setStep] = useState(0);
  const [customer, setCustomer] = useState(null);
  const [rows, setRows] = useState([{ ...EMPTY_APPLIANCE, id: 0 }]);
  const nextId = useRef(1);
  const heading = useRef(null);
  const [values, setValues] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const settings = {
    grid: false,
    generator: false,
    gridHours: null,
    genHours: null,
    gridTariff: String(profile?.default_grid_tariff ?? ""),
    fuelPrice: String(profile?.default_fuel_price ?? ""),
    efficiency: "",
    capex: "",
    lifespan: "",
    ...values,
  };
  const totals = summarize(rows);
  const valid = [
    Boolean(customer),
    !totals.incomplete,
    !Object.keys(settingsErrors(settings)).length,
  ];
  const invalid = valid.indexOf(false);
  const reachable = invalid === -1 ? 3 : invalid;

  function go(index) {
    if (busy || index > reachable) return;
    setStep(index);
    setAttempted(false);
    setError("");
    heading.current.focus();
    heading.current.scrollIntoView?.({ block: "start" });
  }

  async function advance() {
    if (busy) return;
    if (step < 3) {
      if (!valid[step]) return setAttempted(true);
      go(step + 1);
      return;
    }
    if (invalid !== -1) return go(invalid);
    setBusy(true);
    setError("");
    try {
      await runAssessment(assessmentPayload(customer.id, rows, settings));
      navigate(`/installer/customers/${customer.id}`);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          "Couldn’t run the assessment. Check your inputs and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="New assessment"
        description="Compare current energy costs with solar."
      />
      <ol aria-label="Assessment steps" className="grid grid-cols-4 gap-2">
        {steps.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              aria-current={step === index ? "step" : undefined}
              disabled={busy || index > reachable}
              onClick={() => go(index)}
              className="flex h-full w-full cursor-pointer flex-col items-center gap-2 border-b-2 border-gray-100 py-3 text-xs font-medium text-gray-500 disabled:cursor-default aria-[current=step]:border-teal-600 aria-[current=step]:text-teal-700 sm:flex-row"
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full ${index === step ? "bg-teal-700 text-white" : index < reachable ? "bg-teal-50 text-teal-800" : "bg-gray-100"}`}
              >
                {index < reachable && index !== step ? (
                  <Check size={15} />
                ) : (
                  index + 1
                )}
              </span>
              {label}
            </button>
          </li>
        ))}
      </ol>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="min-w-0">
          <h2
            ref={heading}
            tabIndex={-1}
            className="ui-title mb-5 scroll-mt-28"
          >
            {titles[step]}
          </h2>
          <div hidden={step !== 0}>
            <CustomerSelector
              initialId={state?.customerId}
              customer={customer}
              onSelect={setCustomer}
              error={attempted && !customer}
            />
          </div>
          {step === 1 && (
            <ApplianceList
              rows={rows}
              attempted={attempted}
              update={(id, fields) =>
                setRows((prev) =>
                  prev.map((row) =>
                    row.id === id ? { ...row, ...fields } : row,
                  ),
                )
              }
              add={() =>
                setRows([...rows, { ...EMPTY_APPLIANCE, id: nextId.current++ }])
              }
              remove={(id) => setRows(rows.filter((row) => row.id !== id))}
            />
          )}
          {step === 2 && (
            <AssessmentSettings
              settings={settings}
              suggestion={totals.suggestion}
              attempted={attempted}
              update={(key, value) =>
                setValues((prev) => ({ ...prev, [key]: value }))
              }
            />
          )}
          {step === 3 && (
            <AssessmentReview
              customer={customer}
              rows={rows}
              settings={settings}
              go={go}
            />
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-red-50 p-4 text-red-800"
            >
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-gray-100 pt-5">
            {step > 0 && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => go(step - 1)}
              >
                Back
              </Button>
            )}
            <Button className="ml-auto" disabled={busy} onClick={advance}>
              {step < 3 ? "Continue" : busy ? "Running…" : "Run assessment"}
              <ArrowRight size={16} />
            </Button>
          </div>
        </Card>
        <Summary customer={customer} totals={totals} settings={settings} />
      </div>
    </div>
  );
}
