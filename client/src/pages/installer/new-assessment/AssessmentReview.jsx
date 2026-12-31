import { formatNaira } from "../../../utils/formatters";

function Section({ title, edit, children }) {
  return (
    <section className="border-b border-gray-100 pb-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <button
          type="button"
          className="cursor-pointer p-2 font-medium text-teal-700 hover:underline"
          aria-label={`Edit ${title.toLowerCase()}`}
          onClick={edit}
        >
          Edit
        </button>
      </div>
      {children}
    </section>
  );
}

export default function AssessmentReview({ customer, rows, settings, go }) {
  const {
    grid,
    generator,
    gridHours,
    genHours,
    efficiency,
    gridTariff,
    fuelPrice,
    capex,
    lifespan,
  } = settings;
  return (
    <div className="space-y-4">
      <Section title="Customer" edit={() => go(0)}>
        <p className="wrap-anywhere">{customer.name}</p>
        <p className="text-gray-500">
          {[customer.phone, customer.state].filter(Boolean).join(" · ")}
        </p>
      </Section>
      <Section title="Appliances" edit={() => go(1)}>
        <ul className="space-y-2">
          {rows.map((row, i) => (
            <li key={row.id} className="flex flex-wrap justify-between gap-2">
              <span className="wrap-anywhere">
                {row.units} × {row.name || `Appliance ${i + 1}`}
              </span>
              <span className="text-gray-500">
                {row.power} W · {row.hours} h/day
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Energy sources" edit={() => go(2)}>
        <dl className="space-y-3">
          {[
            ["Grid supply", `${gridHours} h/day`],
            ["Grid tariff", grid ? `₦${gridTariff}/kWh` : "Excluded"],
            [
              "Generator",
              generator
                ? `${genHours} h/day · ${efficiency} kWh/L`
                : "Excluded",
            ],
            ...(generator ? [["Fuel price", `₦${fuelPrice}/L`]] : []),
            ["Solar installation", formatNaira(capex)],
            ["System lifespan", `${lifespan} years`],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt className="text-gray-500">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <p className="text-gray-500">
        Running this assessment saves the comparison to the customer’s record.
      </p>
    </div>
  );
}
