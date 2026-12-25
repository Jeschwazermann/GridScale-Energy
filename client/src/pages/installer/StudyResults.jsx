import { useNavigate } from "react-router-dom";
import { Button, Badge, Card, DataTable } from "../../components/installer/ui";
import { studio } from "../../services/installerApi";
import { useState } from "react";
const f = (x) =>
  x == null ? "—" : x.toLocaleString("en-NG", { maximumFractionDigits: 2 });
const money = (x) => (x == null ? "Price required" : "₦" + f(x));
const monthNames = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const units = {
  modules: "PV modules",
  series: "Modules / string",
  strings: "Active trackers",
  pv: "Array kWp",
  packs: "Battery units",
  usable: "Usable DC kWh",
  target: "Backup target kWh AC",
  chargeA: "Charge ceiling A",
  dcA: "Peak bank A",
  acA: "Rated output A",
  coldVoc: "Cold Voc V",
  hotVmp: "Hot Vmp V",
  coldVmp: "Cold Vmp V",
  portrait: "Portrait capacity",
  landscape: "Landscape capacity",
};
function Figures({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
      {Object.entries(items).map(([k, v]) => (
        <div className="rounded-xl bg-slate-50 p-3" key={k}>
          <dt className="ui-caption">{units[k] || k}</dt>
          <dd className="text-lg font-semibold">{f(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
export default function StudyResults({ row, readOnly }) {
  const navigate = useNavigate(),
    [index, setIndex] = useState(1),
    [error, setError] = useState("");
  const s = row.snapshot,
    o = s.options[index],
    a = o.a,
    en = o.energy?.annual,
    fin = o.financial;
  async function download(type) {
    setError("");
    try {
      const { data } = await studio.pdf(row.id, index, type);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(data);
      a.download = "GridScale-" + o.name + "-" + type + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      setError("Download unsuccessful. Please retry.");
    }
  }
  const priced = !o.blocked && o.total != null;
  return (
    <div className="space-y-4 text-sm">
      <header>
        <h2 className="ui-title">
          {s.input.name} · {row.id ? "Saved revision" : "Preview"}
        </h2>
        <p className="ui-caption">
          {s.customer?.name} · {s.input.state} · {s.source}{" "}
          {s.latitude != null && "(" + s.latitude + ", " + s.longitude + ")"} ·
          Minimum {f(Math.min(...s.sun))} sun hours/day
        </p>
      </header>
      <div className="grid gap-2 sm:grid-cols-3">
        {s.options.map((x, i) => (
          <button
            key={x.name}
            aria-pressed={index === i}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-600 aria-pressed:border-teal-700 aria-pressed:bg-teal-50"
            onClick={() => setIndex(i)}
          >
            <strong className="block text-base">{x.name}</strong>
            <p>
              {i ? "All loads" : "Essential only"} · {x.hours} h target
            </p>
            <p className="my-2">
              {f(x.metrics.pv)} kWp · {f(x.metrics.usable)} kWh DC
            </p>
            <Badge tone={x.blocked ? "danger" : "warning"}>
              {x.blocked ? "Redesign" : "Review required"}
            </Badge>
            <p className="mt-2 font-semibold">{money(x.total)}</p>
          </button>
        ))}
      </div>
      <Card className="space-y-4">
        <h3 className="ui-title">Daily schedule</h3>
        <Figures
          items={{
            "Day kWh": a.day,
            "Night kWh": a.night,
            "Peak kW": a.peak / 1000,
            "Peak kVA": a.va / 1000,
            "Starting kVA": a.surge / 1000,
          }}
        />
        <div className="flex h-28 items-end gap-1">
          {a.hours.map(({ w }, i) => (
            <div
              key={i}
              title={i + " h · " + f(w) + " W"}
              style={{ height: Math.max(2, (w / a.peak) * 100) + "%" }}
              className={
                "flex-1 rounded-t " +
                (i >= 6 && i < 18 ? "bg-amber-400" : "bg-teal-800")
              }
            />
          ))}
        </div>
        <div className="flex justify-between text-xs">
          {["00", "06", "12", "18", "24"].map((h) => (
            <span key={h}>{h}</span>
          ))}
        </div>
        <p>
          One starting appliance at a time. Daylight is modelled from 06 to 18.
        </p>
        <h3 className="ui-title">Array → inverter ↔ battery bank</h3>
        {s.models.map((m) => (
          <a
            key={m.key}
            className="block underline"
            href={m.source}
            target="_blank"
            rel="noreferrer"
          >
            {m.name} ↗
          </a>
        ))}
        <Figures items={o.metrics} />
        <Figures
          items={Object.fromEntries(
            Object.entries(o.drops).map(([k, v]) => [k + " drop %", v]),
          )}
        />
        <p className="ui-caption">
          One string per tracker. Resistive copper estimate at 0.0225 Ω·mm²/m,
          230 V single phase. Roof fit assumes one clear rectangle. Confirm all
          runs, correction factors and site limits.
        </p>
        {o.checks.map((c) => (
          <div key={c.message} className="flex items-start gap-2">
            <Badge
              tone={
                { pass: "success", review: "warning", fail: "danger" }[c.status]
              }
            >
              {c.status}
            </Badge>
            <p>{c.message}</p>
          </div>
        ))}
      </Card>
      {en && (
        <Card className="space-y-4">
          <h3 className="ui-title">Annual supply · kWh</h3>
          <Figures
            items={{
              Demand: en.demand,
              "PV DC": en.solar,
              "Direct AC": en.direct,
              "Battery AC": en.stored,
              Grid: en.grid,
              Generator: en.generator,
              Unserved: en.unmet,
              "Unused DC": en.spill,
            }}
          />
          <DataTable caption="Monthly load and supply in kWh">
            <thead>
              <tr>
                {[
                  "Month",
                  "Sun h/day",
                  "Load",
                  "Direct",
                  "Battery",
                  "Grid",
                  "Gen",
                  "Unmet",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.energy.monthly.map((m, i) => (
                <tr key={i}>
                  {[
                    monthNames[i],
                    s.sun[i],
                    m.demand,
                    m.direct,
                    m.stored,
                    m.grid,
                    m.generator,
                    m.unmet,
                  ].map((v, j) => (
                    <td key={j}>{f(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataTable>
          {fin ? (
            <Figures
              items={{
                "Net ₦/year": fin.net,
                "Payback years": fin.payback,
                "NPV ₦": fin.npv,
                "Lifetime ROI %": fin.roi,
              }}
            />
          ) : (
            <p>
              Set all equipment selling prices and applicable energy rates for
              financial estimates.
            </p>
          )}
          <p className="ui-caption">
            8,760 hourly steps with a repeated load profile, synthetic daylight
            curve and initially empty usable storage. Solar charges first after
            direct use. Scheduled grid then generator covers residual demand.
            Savings exclude unserved energy, taxes, financing, replacements and
            degradation.
          </p>
        </Card>
      )}
      <Card className="space-y-4">
        <h3 className="ui-title">Bill of quantities · before VAT</h3>
        {o.lines.map((l, i) => (
          <p key={i} className="flex flex-wrap justify-between gap-2">
            <span>
              {l.quantity} × {l.description}
            </span>
            <strong>
              {money(l.unitPrice == null ? null : l.unitPrice * l.quantity)}
            </strong>
          </p>
        ))}
        <p>Subtotal · {money(o.total)}</p>
        {!row.id ? (
          <p>Save a revision for locked prices and PDF downloads.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {Object.entries({
                report: "Engineering report",
                worksheet: "Worksheet",
                proposal: "Customer proposal",
                boq: "BOQ",
              }).map(([k, title]) => (
                <Button
                  key={k}
                  variant="secondary"
                  disabled={!priced && ["proposal", "boq"].includes(k)}
                  onClick={() => download(k)}
                >
                  {title} PDF
                </Button>
              ))}
              {s.customer && !readOnly && (
                <Button
                  disabled={!priced}
                  onClick={() =>
                    navigate(
                      "/installer/customers/" +
                        s.customer.id +
                        "/quotation-builder",
                      {
                        state: {
                          assessmentId: row.assessment_id,
                          study: { id: row.id, lines: o.lines, name: o.name },
                        },
                      },
                    )
                  }
                >
                  Open quotation
                </Button>
              )}
            </div>
            {!priced && (
              <p>
                Resolve failed checks and set missing selling prices in
                Equipment, then save a new revision.
              </p>
            )}
            {!s.customer && (
              <p>
                Launch a study from a customer assessment to link a quotation.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </Card>
    </div>
  );
}
