import { useState, useEffect } from "react";
import { useLocation, useOutletContext } from "react-router-dom";
import { studio } from "../../services/installerApi";
import { Button, Card, Input, Select } from "../../components/installer/ui";
import StudyResults from "./StudyResults";
import EquipmentPicker from "./EquipmentPicker";
import Equipment, { ModelForm } from "./Equipment";

const templates = {
  Home: [
    ["Lights", 8, 10, 18, 6, 1, true],
    ["Fan", 3, 65, 19, 10, 2, true],
    ["TV", 1, 90, 17, 5, 1, false],
    ["Router", 1, 12, 0, 24, 1, true],
  ],
  Shop: [
    ["Lighting", 6, 15, 8, 12, 1, true],
    ["POS terminal", 2, 20, 8, 12, 1, true],
    ["Fan", 2, 75, 9, 10, 2, false],
  ],
  Office: [
    ["Laptop", 6, 65, 8, 9, 1, true],
    ["Network", 1, 40, 0, 24, 1, true],
    ["Cooling", 1, 950, 10, 6, 3, false],
  ],
};
const defaults = (schema) =>
  Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, v[1]]));
const template = (k) =>
  templates[k].map(([name, qty, watts, start, hours, surge, essential]) => ({
    name,
    qty,
    watts,
    start,
    hours,
    surge,
    essential,
    pf: 0.9,
  }));
const sections = [
  ["Storage, growth & solar losses", 0, 6],
  ["Cell temperatures & roof layout", 6, 12],
  ["Cable runs & AC protection", 12, 21],
  ["Energy supply & economics", 21],
];
const grid = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";
function Numeric({ schema, value, onChange }) {
  return Object.entries(schema).map(([k, [title, , min, max, whole]]) => (
    <Input
      key={k}
      type="number"
      label={title}
      min={min}
      max={max}
      step={whole ? 1 : "any"}
      value={value[k] ?? ""}
      onChange={(e) =>
        onChange(k, e.target.value === "" ? null : Number(e.target.value))
      }
    />
  ));
}
function initial(data, context) {
  const a = context?.assessment,
    c = context?.customer;
  const loads = a?.appliances?.map((l, i) => ({
    ...defaults(data.loadFields),
    name: l.name || "Load " + (i + 1),
    watts: l.power,
    qty: l.units,
    hours: l.hours,
    essential: true,
  }));
  return {
    name: c?.name || "New solar study",
    state: c?.state || "Lagos",
    lga: "",
    p: { ...defaults(data.parameters), tariff: a?.settings?.gridTariff ?? 0 },
    extras: [],
    loads: loads?.length ? loads : template("Home"),
    ...Object.fromEntries(
      Object.keys(data.fields).map((k) => [
        k,
        data.models.find((m) => m.ready && m.kind === k)?.key,
      ]),
    ),
  };
}
export default function Studio({ hidden }) {
  const readOnly = useOutletContext()?.readOnly,
    context = useLocation().state;
  const [data, setData] = useState(null),
    [input, setInput] = useState(null),
    [history, setHistory] = useState([]),
    [row, setRow] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [adding, setAdding] = useState(false),
    [library, setLibrary] = useState(false),
    [parent, setParent] = useState(null),
    [assessment, setAssessment] = useState(context?.assessment?.id);
  useEffect(() => {
    let active = true;
    Promise.all([studio.library(), studio.history()])
      .then(([r, h]) => {
        if (active) {
          setData(r.data);
          setInput(initial(r.data, context));
          setHistory(h.data);
        }
      })
      .catch(() => {
        if (active)
          setError(
            "Unable to open projects. Check the engineering migration and refresh.",
          );
      });
    return () => {
      active = false;
    };
  }, [context]);
  function edit(patch) {
    setInput({ ...input, ...patch });
    setRow(null);
    setError("");
  }
  async function createModel(payload) {
    setBusy(true);
    setError("");
    try {
      const {
        data: { key },
      } = await studio.update(false, payload);
      const model = { ...payload.model, key, ready: true, private: true };
      setData({ ...data, models: [...data.models, model] });
      edit({ [model.kind]: key });
      setAdding(false);
    } catch (e) {
      setError(e.response?.data?.message || "Unable to save equipment.");
    } finally {
      setBusy(false);
    }
  }
  async function run(save, id) {
    setBusy(true);
    setError("");
    try {
      const { data: r } = id
        ? await studio.open(id)
        : await studio.calculate({
            save,
            parent,
            input,
            assessmentId: assessment,
          });
      setRow(r);
      if (r.id) {
        setInput(r.snapshot.input);
        setParent(r.id);
        setAssessment(r.assessment_id);
        if (!id) setHistory((old) => [r, ...old].slice(0, 100));
      }
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Study unavailable. Check all fields and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (hidden) return null;
  if (!data) return <p role="status">{error || "Loading projects…"}</p>;
  return (
    <section className="space-y-4 text-sm">
      <div className="flex flex-wrap items-end gap-3">
        <Button variant="secondary" onClick={() => setLibrary(!library)}>
          {library ? "Return to study" : "Equipment & pricing"}
        </Button>
        <Select
          label="Open saved revision"
          value={parent || ""}
          disabled={busy}
          onChange={(e) => {
            if (e.target.value) {
              setLibrary(false);
              run(false, e.target.value);
            }
          }}
        >
          <option value="">Recent studies</option>
          {history.map((h) => (
            <option value={h.id} key={h.id}>
              {h.name} · {new Date(h.created_at).toLocaleString("en-GB")}
            </option>
          ))}
        </Select>
        {!readOnly && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setInput(initial(data, context));
              setParent(null);
              setAssessment(context?.assessment?.id);
              setRow(null);
              setLibrary(false);
              setError("");
            }}
          >
            New study
          </Button>
        )}
      </div>
      {library ? (
        <Equipment
          readOnly={readOnly}
          onChange={(d) => {
            setData(d);
            if (!row?.id) setRow(null);
          }}
        />
      ) : (
        <>
          {!readOnly && (
            <fieldset className="space-y-4" disabled={busy}>
              <Card className="space-y-4">
                <h2 className="ui-title">01 / Site & load audit</h2>
                <div className={grid}>
                  {[
                    ["name", "Project"],
                    ["state", "State"],
                    ["lga", "LGA for NASA POWER"],
                  ].map(([k, title]) => (
                    <Input
                      key={k}
                      label={title}
                      value={input[k]}
                      onChange={(e) => edit({ [k]: e.target.value })}
                    />
                  ))}
                </div>
                <p className="ui-caption">
                  {assessment
                    ? "Linked assessment · Verify imported hours, names, starting currents and schedules. "
                    : "Standalone study · "}
                  Leave LGA blank for a constant state estimate. Unlisted states
                  use 3.8 h/day.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  Replace loads with{" "}
                  {Object.keys(templates).map((k) => (
                    <Button
                      key={k}
                      variant="secondary"
                      onClick={() => {
                        if (
                          window.confirm("Replace the current load schedule?")
                        )
                          edit({ loads: template(k) });
                      }}
                    >
                      {k}
                    </Button>
                  ))}
                </div>
                {input.loads.map((l, i) => {
                  const change = (key, value) =>
                    edit({
                      loads: input.loads.map((x, j) =>
                        i === j ? { ...x, [key]: value } : x,
                      ),
                    });
                  return (
                    <div
                      className="space-y-3 border-t border-slate-200 pt-3"
                      key={i}
                    >
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <Input
                          label={"Load " + (i + 1)}
                          value={l.name}
                          onChange={(e) => change("name", e.target.value)}
                        />
                        <label className="py-2">
                          <input
                            type="checkbox"
                            checked={l.essential}
                            onChange={(e) =>
                              change("essential", e.target.checked)
                            }
                          />{" "}
                          Essential
                        </label>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            edit({
                              loads: input.loads.filter((_, j) => j !== i),
                            })
                          }
                        >
                          Remove
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
                        <Numeric
                          schema={data.loadFields}
                          value={l}
                          onChange={change}
                        />
                      </div>
                    </div>
                  );
                })}
                <Button
                  variant="secondary"
                  onClick={() =>
                    edit({
                      loads: [
                        ...input.loads,
                        {
                          ...defaults(data.loadFields),
                          name: "",
                          essential: true,
                        },
                      ],
                    })
                  }
                >
                  + Add load
                </Button>
              </Card>
              <Card className="space-y-4">
                <h2 className="ui-title">02 / Select equipment</h2>
                <div className={grid}>
                  {Object.keys(data.fields).map((k) => (
                    <EquipmentPicker
                      key={k}
                      label={
                        {
                          module: "PV module",
                          inverter: "Inverter",
                          battery: "Battery",
                        }[k]
                      }
                      models={data.models.filter(
                        (m) => m.ready && m.kind === k,
                      )}
                      value={input[k]}
                      onChange={(key) => edit({ [k]: key })}
                    />
                  ))}
                </div>
                <Button variant="secondary" onClick={() => setAdding(!adding)}>
                  {adding ? "Cancel" : "+ Add custom equipment"}
                </Button>
                {adding && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <p>
                      Save a private model and select it for this study. Use the
                      exact ratings from the manufacturer’s datasheet.
                    </p>
                    <ModelForm fields={data.fields} submit={createModel} />
                  </div>
                )}
                <h3 className="font-semibold">Additional BOQ items</h3>
                <p className="ui-caption">
                  Pricing only. Verify each part against the system before
                  quoting.
                </p>
                {input.extras.map((item, i) => (
                  <div key={i} className={grid}>
                    <EquipmentPicker
                      label="Item"
                      models={data.models}
                      value={item.key}
                      onChange={(key) =>
                        edit({
                          extras: input.extras.map((x, j) =>
                            i === j ? { ...x, key } : x,
                          ),
                        })
                      }
                    />
                    <Input
                      label="Quantity"
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        edit({
                          extras: input.extras.map((x, j) =>
                            i === j
                              ? { ...x, quantity: Number(e.target.value) }
                              : x,
                          ),
                        })
                      }
                    />
                    <Button
                      variant="secondary"
                      onClick={() =>
                        edit({ extras: input.extras.filter((_, j) => j !== i) })
                      }
                    >
                      Remove item
                    </Button>
                  </div>
                ))}
                <Button
                  variant="secondary"
                  onClick={() =>
                    edit({
                      extras: [...input.extras, { key: "", quantity: 1 }],
                    })
                  }
                >
                  + Add BOQ item
                </Button>
                <p className="ui-caption">
                  Recalculating uses current specifications and selling prices.
                  Saved results retain the original values.
                </p>
              </Card>
              <Card className="space-y-3">
                <h2 className="ui-title">03 / Check design assumptions</h2>
                {sections.map(([title, start, end]) => (
                  <details
                    className="border-t border-slate-200 py-3"
                    key={title}
                  >
                    <summary className="cursor-pointer font-medium">
                      {title}
                    </summary>
                    <div className={grid + " mt-3"}>
                      <Numeric
                        schema={Object.fromEntries(
                          Object.entries(data.parameters).slice(start, end),
                        )}
                        value={input.p}
                        onChange={(k, v) => edit({ p: { ...input.p, [k]: v } })}
                      />
                    </div>
                  </details>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => run(false)}>
                    {busy ? "Working…" : "Compare designs"}
                  </Button>
                  <Button variant="secondary" onClick={() => run(true)}>
                    Calculate & save revision
                  </Button>
                </div>
              </Card>
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
          {row && (
            <StudyResults
              key={row.id || "preview"}
              row={row}
              readOnly={readOnly}
            />
          )}
        </>
      )}
    </section>
  );
}
