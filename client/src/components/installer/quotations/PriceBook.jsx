import { useEffect, useState } from "react";
import Papa from "papaparse";
import {
  loadCatalogue,
  saveCatalogue,
  deleteEquipment,
} from "../../../services/installerApi";
import { formatNaira } from "../../../utils/formatters";
import { Button, Input } from "../ui";

const blank = { sku: "", description: "", cost: "", price: "" };
const template =
  "sku,description,cost,price\nPV550,550Wp solar panel,90000,110000\n";

function Editor({ onAdd, readOnly }) {
  const [rows, setRows] = useState([]);
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [batch, setBatch] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    loadCatalogue()
      .then((data) => {
        if (active) {
          setRows(data);
          setLoaded(true);
        }
      })
      .catch(() =>
        setMessage("Cannot load saved equipment. Close and reopen to retry."),
      )
      .finally(() => setBusy(false));
    return () => {
      active = false;
    };
  }, []);

  async function change(items, sku) {
    setBusy(true);
    setMessage("");
    try {
      if (sku) await deleteEquipment(sku);
      else await saveCatalogue(items);
      setDraft(blank);
      setEditing(false);
      setBatch([]);
      setMessage(sku ? "Removed from catalogue." : "Saved to catalogue.");
      setLoaded(false);
      setRows(await loadCatalogue());
      setLoaded(true);
    } catch (err) {
      setMessage(
        err.response?.status === 400
          ? err.response.data.message
          : "Could not confirm changes. Reopen the catalogue to check before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function preview(file) {
    setBatch([]);
    if (!file) return;
    if (file.size > 500000) return setMessage("Choose a CSV under 500 KB.");
    setBusy(true);
    try {
      const { data, errors, meta } = Papa.parse(await file.text(), {
        header: true,
        delimiter: ",",
        skipEmptyLines: "greedy",
        transformHeader: (h) => h.trim().toLowerCase(),
      });
      if (
        errors.length ||
        meta.fields.length !== 4 ||
        !Object.keys(blank).every((key) => meta.fields.includes(key)) ||
        !data.length ||
        data.length > 500
      )
        throw new Error();
      setBatch(data);
      setMessage("");
    } catch {
      setMessage("Use the CSV template with 1–500 rows.");
    } finally {
      setBusy(false);
    }
  }

  const matches = rows.filter((r) =>
    (r.sku + " " + r.description)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const existing = new Set(rows.map((r) => r.sku));
  const duplicate = existing.has(draft.sku.trim().toUpperCase());
  const margin = (cost, price) =>
    Number(price) > 0
      ? ((1 - cost / price) * 100).toFixed(1) + "% margin"
      : "No selling price";
  return (
    <div className="mt-4 space-y-4">
      <p className="ui-caption">
        Private supplier costs stay here. Each quote keeps its own selling
        prices.
      </p>
      {message && <p role="status">{message}</p>}
      {busy && <p>Updating catalogue…</p>}
      {loaded && (
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <Input
            label="Search saved equipment"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="max-h-72 divide-y divide-slate-200 overflow-auto">
            {matches.map((row) => (
              <div
                key={row.sku}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0 break-words">
                  <strong>{row.description}</strong>
                  <p className="ui-caption">
                    {row.sku} · Cost {formatNaira(row.cost)} ·{" "}
                    {margin(row.cost, row.price)}
                  </p>
                </div>
                {readOnly ? (
                  <span>{formatNaira(row.price)}</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className="text-sm underline"
                      onClick={() => {
                        setDraft(row);
                        setEditing(true);
                        setMessage("");
                      }}
                    >
                      Edit
                    </button>
                    <Button
                      onClick={() => onAdd(row.description, Number(row.price))}
                    >
                      Add · {formatNaira(row.price)}
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {!matches.length && (
              <p className="ui-caption">
                {rows.length
                  ? "No matching equipment."
                  : "Save your first product below."}
              </p>
            )}
          </div>
          {!readOnly && (
            <>
              <form
                className="space-y-3 rounded-xl bg-slate-50 p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  change([draft]);
                }}
              >
                <h3 className="font-semibold">
                  {editing ? "Edit equipment" : "New equipment"}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {Object.entries({
                    sku: "SKU",
                    description: "Brand, model and specifications",
                    cost: "Supplier cost (₦)",
                    price: "Selling price (₦)",
                  }).map(([key, label]) => (
                    <Input
                      key={key}
                      label={label}
                      required
                      value={draft[key]}
                      readOnly={editing && key === "sku"}
                      {...(key === "cost" || key === "price"
                        ? { type: "number", min: 0, step: 0.01 }
                        : { maxLength: key === "sku" ? 48 : 240 })}
                      onChange={(e) =>
                        setDraft({ ...draft, [key]: e.target.value })
                      }
                    />
                  ))}
                </div>
                {draft.cost !== "" && draft.price !== "" && (
                  <p>
                    {formatNaira(draft.price - draft.cost)} gross profit ·{" "}
                    {margin(draft.cost, draft.price)}
                  </p>
                )}
                {duplicate && !editing && (
                  <p>SKU already exists. Edit that product above.</p>
                )}
                <div className="flex flex-wrap items-center gap-4">
                  <Button type="submit" disabled={duplicate && !editing}>
                    Save equipment
                  </Button>
                  {editing && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(blank);
                          setEditing(false);
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="text-red-800"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Remove " + draft.sku + " from your catalogue?",
                            )
                          )
                            change(null, draft.sku);
                        }}
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </form>
              <details>
                <summary className="cursor-pointer font-medium">
                  Import or update prices by CSV
                </summary>
                <p className="my-2 text-sm">
                  Use plain naira amounts without currency symbols or commas.
                  Matching SKUs replace existing entries.
                </p>
                <a
                  className="text-teal-800 underline"
                  download="equipment.csv"
                  href={
                    "data:text/csv;charset=utf-8," +
                    encodeURIComponent(template)
                  }
                >
                  Download example CSV
                </a>
                <input
                  className="my-3 block w-full"
                  type="file"
                  aria-label="Equipment CSV"
                  accept=".csv"
                  onChange={(e) => {
                    preview(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
                {batch.length > 0 && (
                  <Button onClick={() => change(batch)}>
                    Import {batch.length} rows · replace{" "}
                    {
                      batch.filter((r) =>
                        existing.has(r.sku.trim().toUpperCase()),
                      ).length
                    }{" "}
                    existing
                  </Button>
                )}
              </details>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}

export default function PriceBook({ onAdd, readOnly }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 rounded-xl border border-teal-200 p-4">
      <button
        type="button"
        aria-expanded={open}
        className="font-semibold text-teal-800"
        onClick={() => setOpen(!open)}
      >
        {open ? "Close my catalogue" : "My equipment catalogue"}
      </button>
      {open && <Editor onAdd={onAdd} readOnly={readOnly} />}
    </div>
  );
}
