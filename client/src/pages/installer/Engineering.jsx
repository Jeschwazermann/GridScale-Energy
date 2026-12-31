import Studio from "./Studio";
import { useOutletContext } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  engineeringTools,
  engineeringHistory,
  runEngineering,
} from "../../services/installerApi";
import { Button, Input } from "../../components/installer/ui";

const number = new Intl.NumberFormat("en-NG", { maximumSignificantDigits: 6 });

function Calculator({ tool }) {
  const readOnly = useOutletContext()?.readOnly;
  const [inputs, setInputs] = useState(() =>
    tool.fields.map((field) => field[1]),
  );
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [name, setName] = useState("");
  const [compare, setCompare] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saved = history.filter(
    (row) => row.snapshot.tool === tool.id && row.snapshot.version === 1,
  );
  const reference = saved.find((row) => row.id === compare);
  useEffect(() => {
    let active = true;
    engineeringHistory()
      .then(({ data }) => {
        if (active) setHistory(data);
      })
      .catch(() => {
        if (active)
          setError("Saved scenarios unavailable. You can still calculate.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(save) {
    setBusy(true);
    setError("");
    try {
      const { data } = await runEngineering({
        tool: tool.id,
        inputs: inputs.map(Number),
        name: save ? name : undefined,
      });
      if (save) {
        setHistory((rows) => [data, ...rows]);
        setCompare(data.id);
        setName("");
      } else setResult(data.results);
    } catch (err) {
      setError(err.response?.data?.message || "Request failed. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form
        className="rounded-2xl border border-slate-200 bg-white p-5"
        onSubmit={(event) => {
          event.preventDefault();
          run(false);
        }}
      >
        <h2 className="text-xl font-semibold">{tool.title}</h2>
        <p className="my-3 text-sm text-slate-600">{tool.assumption}</p>
        <fieldset disabled={busy || readOnly} className="grid gap-4">
          {tool.fields.map(([label, , min, max], i) => (
            <Input
              key={label}
              label={label}
              type="number"
              required
              min={min}
              max={max}
              step="any"
              value={inputs[i]}
              onChange={(event) => {
                setInputs(
                  inputs.map((v, j) => (j === i ? event.target.value : v)),
                );
                setResult(null);
              }}
            />
          ))}
          <Button type="submit">Calculate</Button>
        </fieldset>
      </form>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-xl font-semibold">Compare scenarios</h2>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {saved.length > 0 && (
          <>
            <select
              className="w-full rounded-lg border p-3"
              aria-label="Saved scenario"
              value={compare}
              onChange={(e) => setCompare(e.target.value)}
            >
              <option value="">Choose a saved scenario</option>
              {saved.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} ·{" "}
                  {new Date(row.created_at).toLocaleDateString("en-GB")}
                </option>
              ))}
            </select>
            {reference && (
              <button
                disabled={busy}
                className="text-teal-800 underline"
                onClick={() => {
                  setInputs(reference.snapshot.inputs);
                  setResult(reference.snapshot.results);
                }}
              >
                Load saved inputs
              </button>
            )}
          </>
        )}
        {result ? (
          <>
            <table className="w-full text-right text-sm tabular-nums">
              <thead>
                <tr>
                  <th className="text-left">Estimate</th>
                  {reference && <th>Saved</th>}
                  <th>Current</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(result).map(([label, value]) => (
                  <tr key={label} className="border-t border-slate-100">
                    <td className="py-3 text-left">{label}</td>
                    {reference && (
                      <td>
                        {number.format(reference.snapshot.results[label])}
                      </td>
                    )}
                    <td className="font-semibold text-teal-800">
                      {number.format(value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Input
              label="Scenario name"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              disabled={readOnly || busy || !name.trim()}
              onClick={() => run(true)}
            >
              Save scenario
            </Button>
          </>
        ) : (
          <p className="rounded-xl bg-teal-50 p-4 text-sm">
            {readOnly
              ? "Select a saved scenario to review its results."
              : "Adjust the example inputs and calculate to see your estimates here."}
          </p>
        )}
      </section>
    </div>
  );
}

export default function Engineering() {
  const [project, setProject] = useState(true);
  const [tools, setTools] = useState([]);
  const [selected, setSelected] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    engineeringTools()
      .then(({ data }) => setTools(data))
      .catch(() => setFailed(true));
  }, []);
  const tool = tools.find((t) => t.id === selected) || tools[0];
  return (
    <main className="space-y-5">
      <h1 className="text-2xl font-bold">Engineering tools</h1>
      <p className="text-sm text-slate-600">
        Preliminary estimates only. Verify equipment specifications and site
        conditions before installation.
      </p>
      <div className="flex gap-2">
        {["Design projects", "Standalone calculators"].map((title, i) => (
          <Button
            key={title}
            variant={project === (i === 0) ? "primary" : "secondary"}
            onClick={() => setProject(i === 0)}
          >
            {title}
          </Button>
        ))}
      </div>
      <Studio hidden={!project} />
      {project ? null : tool ? (
        <>
          <div className="flex flex-wrap gap-2">
            {tools.map((t) => (
              <button
                key={t.id}
                aria-pressed={tool.id === t.id}
                onClick={() => setSelected(t.id)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm aria-pressed:bg-teal-800 aria-pressed:text-white"
              >
                {t.title}
              </button>
            ))}
          </div>
          <Calculator key={tool.id} tool={tool} />
        </>
      ) : (
        <p role="status">
          {failed
            ? "Unable to load tools. Refresh to retry."
            : "Loading tools…"}
        </p>
      )}
    </main>
  );
}
