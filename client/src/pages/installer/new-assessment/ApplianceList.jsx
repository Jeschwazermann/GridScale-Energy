import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "../../../components/installer/ui";
import { APPLIANCE_LIBRARY, applianceErrors } from "./assessmentHelpers";
import { formatEnergy } from "../../../utils/formatters";

export default function ApplianceList({
  rows,
  update,
  add,
  remove,
  attempted,
}) {
  return (
    <div className="space-y-4">
      <p className="text-gray-500">
        Search the catalogue or enter a custom appliance. Check the wattage
        against its label.
      </p>
      <datalist id="catalogue">
        {APPLIANCE_LIBRARY.map(({ name, power, category }) => (
          <option key={name} value={name}>
            {category} · {power} W
          </option>
        ))}
      </datalist>
      {rows.map((row, index) => {
        const errors = applianceErrors(row);
        const complete = !Object.keys(errors).length;
        return (
          <fieldset
            key={row.id}
            className="min-w-0 space-y-3 rounded-xl border border-gray-100 p-4"
          >
            <legend className="px-1 text-xs font-semibold text-teal-700">
              Appliance {index + 1}
            </legend>
            <Input
              label="Appliance name"
              list="catalogue"
              autoComplete="off"
              placeholder="Search or type a name"
              value={row.name}
              onChange={(event) => {
                const name = event.target.value;
                const item = APPLIANCE_LIBRARY.find(
                  (entry) => entry.name.toLowerCase() === name.toLowerCase(),
                );
                update(
                  row.id,
                  item ? { name, power: String(item.power) } : { name },
                );
              }}
            />
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ["power", "Power (W)"],
                ["hours", "Hours per day"],
                ["units", "Quantity"],
              ].map(([key, label]) => (
                <Input
                  key={key}
                  label={label}
                  type="number"
                  min={key === "units" ? 1 : 0}
                  step={key === "units" ? 1 : "any"}
                  max={key === "hours" ? 24 : undefined}
                  value={row[key]}
                  error={(attempted || row[key] !== "") && errors[key]}
                  onChange={(e) => update(row.id, { [key]: e.target.value })}
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-teal-700">
                {complete
                  ? formatEnergy(
                      (row.power * row.hours * row.units) / 1000,
                      "kWh/day",
                    )
                  : "Usage pending"}
              </span>
              {rows.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove appliance ${index + 1}`}
                  onClick={() => remove(row.id)}
                  className="flex cursor-pointer items-center gap-2 p-2 text-xs text-red-800"
                >
                  <Trash2 size={15} /> Remove
                </button>
              )}
            </div>
          </fieldset>
        );
      })}
      <Button variant="secondary" onClick={add}>
        <Plus size={16} />
        Add appliance
      </Button>
    </div>
  );
}
