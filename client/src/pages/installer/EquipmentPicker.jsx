import { useRef, useState } from "react";
import { Input, Select } from "../../components/installer/ui";

function brandOf({ name }) {
  return (
    name.match(/^(Canadian Solar|JA Solar|Felicity Solar|\S+)/i)?.[0] || name
  );
}

function describe(model) {
  if (!model) return "Choose equipment";
  const { name, kind, specs = {} } = model;
  const { watts, volts, ah } = specs;
  let rating = "";
  if (kind === "battery" && volts && ah)
    rating = Number(((volts * ah) / 1000).toFixed(3)) + " kWh";
  else if (kind === "inverter" && watts) rating = watts / 1000 + " kW";
  else if (watts) rating = watts + " W";
  return [name, rating, model.private && "Private"].filter(Boolean).join(" · ");
}

export default function EquipmentPicker({ label, models, value, onChange }) {
  const [brand, setBrand] = useState("");
  const [query, setQuery] = useState("");
  const panel = useRef(null);
  const brands = [...new Set(models.map(brandOf))].sort();
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = models.filter((m) => {
    const text = describe(m).toLowerCase();
    return (
      (!brand || brandOf(m) === brand) && terms.every((t) => text.includes(t))
    );
  });

  return (
    <div className="min-w-0 space-y-1">
      <span className="ui-caption">{label}</span>
      <details
        ref={panel}
        className="rounded-lg border border-slate-300 p-3"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            panel.current.open = false;
            panel.current.querySelector("summary").focus();
          }
        }}
        onToggle={(e) => {
          if (!e.currentTarget.open) {
            setQuery("");
            setBrand("");
          }
        }}
      >
        <summary
          className="cursor-pointer break-words font-medium"
          aria-label={
            label + ": " + describe(models.find((m) => m.key === value))
          }
        >
          {describe(models.find((m) => m.key === value))}
        </summary>
        <div className="mt-3 space-y-2">
          <Input
            type="search"
            label={"Search " + label}
            value={query}
            placeholder="Brand, model or rating"
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select
            label={label + " brand"}
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
          >
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
          <div className="max-h-52 overflow-y-auto">
            {matches.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={m.key === value}
                className="block w-full rounded px-2 py-2 text-left hover:bg-slate-100 aria-pressed:bg-emerald-50 aria-pressed:text-emerald-900"
                onClick={() => {
                  onChange(m.key);
                  panel.current.open = false;
                  panel.current.querySelector("summary").focus();
                }}
              >
                {describe(m)}
              </button>
            ))}
            {!matches.length && <p role="status">No matching equipment</p>}
          </div>
        </div>
      </details>
    </div>
  );
}
