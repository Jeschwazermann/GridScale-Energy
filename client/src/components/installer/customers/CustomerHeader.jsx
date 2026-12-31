import { Link } from "react-router-dom";
import { Mail, MapPin, Pencil, Phone, Plus } from "lucide-react";
import {
  formatCapacity,
  formatDate,
  formatEnergy,
  formatNaira,
} from "../../../utils/formatters";
import { Button, Card } from "../ui";
import CustomerStatus from "./CustomerStatus";

export default function CustomerHeader({
  readOnly,
  customer,
  onEdit,
  onStatus,
  assessments,
  index,
  onSelect,
  sizing,
}) {
  const selected = assessments[index];
  const result = selected?.result ?? selected?.results;
  const metrics = [
    [
      "Effective daily load",
      formatEnergy(result?.energy?.effectiveDailyKWh, "kWh/day"),
    ],
    ["Solar capacity", formatCapacity(sizing?.panels?.totalKwp)],
    ["Est. yearly savings", formatNaira(result?.comparison?.savingsPerYear)],
  ];
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="ui-caption mb-2">
            Customer since {formatDate(customer.created_at)}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="wrap-anywhere">{customer.name}</h1>
            <CustomerStatus customer={customer} onSaved={onStatus} />
          </div>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={15} />
              Edit
            </Button>
            <Button
              as={Link}
              to="/installer/new-assessment"
              state={{ customerId: customer.id, customerName: customer.name }}
            >
              <Plus size={16} />
              New assessment
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-3 text-gray-500">
        {customer.phone && (
          <a
            className="flex items-center gap-2 hover:underline"
            href={`tel:${customer.phone}`}
          >
            <Phone size={15} />
            {customer.phone}
          </a>
        )}
        {customer.email && (
          <a
            className="flex items-center gap-2 wrap-anywhere hover:underline"
            href={`mailto:${customer.email}`}
          >
            <Mail size={15} />
            {customer.email}
          </a>
        )}
        {customer.state ? (
          <span className="flex items-center gap-2 wrap-anywhere">
            <MapPin size={15} />
            {[customer.address, customer.lga, customer.state]
              .filter(Boolean)
              .join(", ")}
          </span>
        ) : (
          !readOnly && (
            <button onClick={onEdit} className="text-teal-700">
              Add location for sizing
            </button>
          )
        )}
      </div>
      {customer.notes && (
        <p className="wrap-anywhere text-gray-500">{customer.notes}</p>
      )}
      {selected && (
        <div className="border-t border-gray-100 pt-4">
          <label className="flex flex-wrap items-center justify-between gap-3 font-medium">
            Assessment history ({assessments.length})
            <select
              className="ui-input max-w-full sm:w-auto"
              value={index}
              onChange={(event) => onSelect(Number(event.target.value))}
            >
              {assessments.map((row, i) => (
                <option key={row.id} value={i}>
                  #{assessments.length - i} · {formatDate(row.created_at)}
                  {i === 0 && " (latest)"}
                </option>
              ))}
            </select>
          </label>
          <dl className="mt-4 grid gap-4 rounded-xl bg-(--forest) p-5 text-white lg:grid-cols-3">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-emerald-100">{label}</dt>
                <dd className="mt-1 text-xl font-semibold wrap-anywhere">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {!sizing && (
            <p className="ui-caption mt-2">
              Open System sizing to check solar capacity.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
