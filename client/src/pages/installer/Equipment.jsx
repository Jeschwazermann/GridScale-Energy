import { useState, useEffect } from "react";
import {
  Button,
  Card,
  Input,
  Select,
  Badge,
} from "../../components/installer/ui";
import { studio } from "../../services/installerApi";

const format = (n) => "₦" + n.toLocaleString("en-NG");
const grid = "grid gap-3 sm:grid-cols-2 xl:grid-cols-3";
const names = {
  vocPct: "Voc coefficient (%/°C)",
  bankV: "Bank class (V)",
  rearImp: "Bifacial Imp (A)",
  rearIsc: "Bifacial Isc (A)",
  iscA: "Tracker Isc limit (A)",
  inputA: "Tracker operating A",
  maxVoc: "Maximum Voc (V)",
  parallel: "Parallel limit",
  recommendedA: "Recommended A",
  mpptMin: "MPPT minimum V",
  mpptMax: "MPPT maximum V",
  surgeVA: "Surge VA",
  pvWatts: "Maximum PV W",
};
export function ModelForm({ model, fields, submit }) {
  const [kind, setKind] = useState(model?.kind || "module");
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        const specs = Object.fromEntries(
          fields[kind].filter((k) => data[k]).map((k) => [k, Number(data[k])]),
        );
        submit({
          action: model ? "revise" : "create",
          key: model?.key,
          model: { name: data.name, kind, source: data.source, specs },
        });
      }}
    >
      <Select
        label="Category"
        disabled={!!model}
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      >
        {Object.keys(fields).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </Select>
      <Input
        label="Brand and exact model"
        name="name"
        required
        readOnly={!!model}
        defaultValue={model?.name}
      />
      <Input
        label="Datasheet URL"
        name="source"
        type="url"
        required
        defaultValue={model?.source}
      />
      <div key={kind} className={grid}>
        {fields[kind].map((k) => {
          const optional = [
            "surgeVA",
            "surgeWatts",
            "surgeSeconds",
            "lengthMm",
            "widthMm",
            "rearImp",
            "rearIsc",
            "iscA",
            "dischargeA",
          ].includes(k);
          return (
            <Input
              key={k}
              type="number"
              step="any"
              label={(names[k] || k) + (optional ? " (optional)" : "")}
              name={k}
              required={!optional}
              defaultValue={model?.specs[k]}
            />
          );
        })}
      </div>
      <Button type="submit">{model ? "Save revision" : "Add model"}</Button>
    </form>
  );
}
export default function Equipment({
  shared = false,
  readOnly = false,
  onChange,
}) {
  const [data, setData] = useState(null),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState(""),
    [key, setKey] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false);
  useEffect(() => {
    let active = true;
    studio
      .library(shared)
      .then((r) => {
        if (active) setData(r.data);
      })
      .catch(() => {
        if (active)
          setError(
            "Library unavailable. Check the engineering migration and refresh.",
          );
      });
    return () => {
      active = false;
    };
  }, [shared]);
  async function submit(payload) {
    setBusy(true);
    setError("");
    try {
      await studio.update(shared, payload);
      const r = await studio.library(shared);
      setData(r.data);
      onChange?.(r.data);
      setEditing(false);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          "Unable to update library. Refresh and check your access.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return <p role="status">{error || "Opening equipment library…"}</p>;
  const matches = data.models
    .filter(
      (m) =>
        (!kind || m.kind === kind) &&
        m.name.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => Number(b.ready) - Number(a.ready));
  const m = matches.find((m) => m.key === key) || matches[0];
  return (
    <Card className="space-y-4 text-sm">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="ui-title">
          {shared ? "Shared equipment" : "Equipment & private prices"}
        </h2>
        {!readOnly && (
          <Button
            variant="secondary"
            onClick={() => setEditing(editing ? false : "new")}
          >
            {editing
              ? "Cancel"
              : shared
                ? "Add shared model"
                : "Add private model"}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="space-y-4">
        {editing ? (
          <ModelForm
            fields={data.fields}
            model={editing === "new" ? null : m}
            submit={submit}
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Search brand or SKU"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Select
                label="Category"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="">All categories</option>
                {[...new Set(data.models.map((m) => m.kind))].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </div>
            {m ? (
              <>
                <Select
                  label={matches.length + " matches"}
                  value={m.key}
                  onChange={(e) => setKey(e.target.value)}
                >
                  {matches.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.name}
                      {x.retired ? " · retired" : x.ready ? "" : " · reference"}
                    </option>
                  ))}
                </Select>
                <Badge tone={m.ready && !m.retired ? "success" : "warning"}>
                  {m.retired
                    ? "Retired"
                    : m.ready
                      ? "Preliminary sizing"
                      : "Reference only"}
                </Badge>{" "}
                <a
                  className="underline"
                  href={m.source}
                  target="_blank"
                  rel="noreferrer"
                >
                  Manufacturer or supplier source ↗
                </a>
                <p className="ui-caption break-all">
                  {m.private ? "Private" : "Shared"} · Revision {m.revision}
                </p>
                <dl className={grid}>
                  {Object.entries(m.specs).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex justify-between rounded-lg bg-slate-50 p-3"
                    >
                      <dt>{names[k] || k}</dt>
                      <dd className="font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                {m.market && (
                  <p>
                    <a
                      className="underline"
                      href={m.market.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Supplier observation
                    </a>{" "}
                    · {format(m.market.price)} · {m.market.date}{" "}
                    {m.stale && "· Older than 30 days"} · Confirm stock and
                    exact variant
                  </p>
                )}
                {!readOnly && (
                  <form
                    key={m.key + m.revision + m.price?.date}
                    className="space-y-3 border-t border-slate-200 pt-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      submit(
                        shared
                          ? {
                              action: "market",
                              key: m.key,
                              market: { ...v, price: Number(v.price) },
                            }
                          : {
                              action: "price",
                              key: m.key,
                              price: {
                                sell: Number(v.sell),
                                cost: v.cost ? Number(v.cost) : null,
                              },
                            },
                      );
                    }}
                  >
                    <div className={grid}>
                      {shared ? (
                        <>
                          <Input
                            required
                            type="url"
                            label="Supplier listing URL"
                            name="source"
                          />
                          <Input
                            required
                            type="date"
                            name="date"
                            label="Observed on"
                          />
                          <Input
                            required
                            type="number"
                            min={1}
                            step=".01"
                            label="Observed ₦"
                            name="price"
                          />
                        </>
                      ) : (
                        <>
                          <Input
                            type="number"
                            name="cost"
                            min={0}
                            step=".01"
                            defaultValue={m.price?.cost}
                            label="Private unit cost ₦"
                          />
                          <Input
                            required
                            type="number"
                            name="sell"
                            min={1}
                            step=".01"
                            defaultValue={m.price?.sell}
                            label="Selling price ₦"
                          />
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit">
                        {shared ? "Record observation" : "Save private prices"}
                      </Button>
                      {m.ready && (shared || m.private) && (
                        <Button
                          variant="secondary"
                          onClick={() => setEditing("revise")}
                        >
                          Revise specs
                        </Button>
                      )}
                      {shared && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            submit({
                              action: m.retired ? "restore" : "retire",
                              key: m.key,
                            })
                          }
                        >
                          {m.retired ? "Restore" : "Retire"}
                        </Button>
                      )}
                    </div>
                  </form>
                )}
              </>
            ) : (
              <p>No models match.</p>
            )}
          </>
        )}
      </fieldset>
    </Card>
  );
}
