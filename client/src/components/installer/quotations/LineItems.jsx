import { Trash2 } from "lucide-react";
import { formatNaira } from "../../../utils/formatters";
import { EmptyState, Input } from "../ui";

export default function LineItems({ items, update, remove }) {
  if (!items.length)
    return (
      <EmptyState
        title="No items yet"
        description="Choose equipment above or add a custom item."
      />
    );
  return (
    <div className="divide-y divide-gray-100">
      {items.map((item, index) => (
        <fieldset key={item.id ?? index} className="min-w-0 py-4">
          <legend className="sr-only">Item {index + 1}</legend>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_5rem_minmax(8rem,0.6fr)]">
            <Input
              label="Description"
              value={item.description}
              onChange={(e) => update(index, "description", e.target.value)}
            />
            <Input
              label="Qty"
              type="number"
              min="1"
              step="1"
              value={item.quantity}
              onChange={(e) => update(index, "quantity", e.target.value)}
            />
            <Input
              label="Unit price (₦)"
              type="number"
              min="0"
              step="0.01"
              value={item.unitPrice}
              onChange={(e) => update(index, "unitPrice", e.target.value)}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <button
              className="flex cursor-pointer items-center gap-2 py-2 text-xs text-red-800"
              aria-label={`Remove item ${index + 1}`}
              onClick={() => remove(index)}
            >
              <Trash2 size={15} />
              Remove
            </button>
            <span className="text-sm font-semibold">
              {formatNaira(item.quantity * item.unitPrice)}
            </span>
          </div>
        </fieldset>
      ))}
    </div>
  );
}
