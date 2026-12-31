import { Fuel, Sun, Zap } from "lucide-react";
import { Button, Input, Select } from "../../../components/installer/ui";
import { formatNaira } from "../../../utils/formatters";
import {
  GEN_EFFICIENCY_OPTIONS,
  GRID_HOUR_OPTIONS,
  GEN_HOUR_OPTIONS,
  gridHoursLabel,
  genHoursLabel,
  settingsErrors,
} from "./assessmentHelpers";

function Hours({ title, options, value, choose, error, hint }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-medium">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((hours) => (
          <button
            type="button"
            key={hours}
            aria-pressed={value === hours}
            onClick={() => choose(hours)}
            className="min-h-11 min-w-12 cursor-pointer rounded-lg border border-gray-100 bg-white px-3 font-medium hover:border-teal-600 aria-pressed:bg-teal-700 aria-pressed:text-white"
          >
            {hours}h
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-red-800">
          {error}
        </p>
      ) : (
        value != null && <p className="ui-caption mt-2">{hint}</p>
      )}
    </fieldset>
  );
}

export default function AssessmentSettings({
  settings,
  update,
  attempted,
  suggestion,
}) {
  const errors = settingsErrors(settings);
  const { grid, generator, gridHours, genHours } = settings;
  function field(key) {
    return {
      value: settings[key],
      onChange: (event) => update(key, event.target.value),
      error: attempted ? errors[key] : undefined,
    };
  }

  return (
    <div className="space-y-6">
      <p className="text-gray-500">Choose the sources to compare with solar.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["grid", "Grid", Zap],
          ["generator", "Generator", Fuel],
        ].map(([key, label, Icon]) => (
          <label
            key={key}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-gray-100 p-4 font-medium has-checked:border-teal-600 has-checked:bg-teal-50"
          >
            <Icon size={18} />
            {label}
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => update(key, e.target.checked)}
              className="ml-auto size-5 accent-teal-700"
            />
          </label>
        ))}
      </div>
      {attempted && errors.sources && (
        <p role="alert" className="text-red-800">
          {errors.sources}
        </p>
      )}
      {grid && (
        <Input
          type="number"
          label="Grid tariff (₦/kWh)"
          {...field("gridTariff")}
        />
      )}
      {generator && (
        <>
          <Input
            type="number"
            label="Fuel price (₦/litre)"
            {...field("fuelPrice")}
          />
          <Select label="Generator size" {...field("efficiency")}>
            <option value="">Select generator size</option>
            {GEN_EFFICIENCY_OPTIONS.map(({ label, value }) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </Select>
        </>
      )}
      {(grid || generator) && (
        <Hours
          title="Grid supply per day"
          options={GRID_HOUR_OPTIONS}
          value={gridHours}
          choose={(hours) => update("gridHours", hours)}
          error={attempted && errors.gridHours}
          hint={gridHoursLabel(gridHours)}
        />
      )}
      {generator && (
        <Hours
          title="Generator use per day"
          options={GEN_HOUR_OPTIONS}
          value={genHours}
          choose={(hours) => update("genHours", hours)}
          error={(attempted || genHours != null) && errors.genHours}
          hint={gridHours != null && genHoursLabel(genHours, gridHours)}
        />
      )}
      <div className="space-y-4 border-t border-gray-100 pt-5">
        <h3 className="flex items-center gap-2 font-semibold">
          <Sun size={18} className="text-amber-600" />
          Solar investment
        </h3>
        <Input
          label="Installed cost (₦)"
          type="number"
          {...field("capex")}
          hint="Include panels, inverter, storage and labour."
        />
        {suggestion && (
          <Button
            variant="secondary"
            onClick={() => update("capex", String(suggestion))}
          >
            Use estimate of {formatNaira(suggestion)}
          </Button>
        )}
        <Input
          label="System lifespan (years)"
          type="number"
          {...field("lifespan")}
        />
      </div>
    </div>
  );
}
