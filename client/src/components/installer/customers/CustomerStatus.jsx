import { useOutletContext } from "react-router-dom";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { customerStatuses } from "../../../constants/customerStatuses";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../contexts/useAuth";

export default function CustomerStatus({ customer, onSaved }) {
  const readOnly = useOutletContext()?.readOnly;
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = customerStatuses.find(({ id }) => id === customer.status);

  async function update(value) {
    setSaving(true);
    setFailed(false);
    try {
      const { data, error } = await supabase
        .from("customers")
        .update({ status: value, updated_at: new Date().toISOString() })
        .eq("id", customer.id)
        .eq("installer_id", user.id)
        .select("status")
        .single();
      if (error || !data) throw error;
      onSaved(data.status);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div
        className={`relative inline-flex items-center rounded-full ${status?.style ?? "bg-gray-100"}`}
      >
        <select
          aria-label={`Status for ${customer.name}`}
          value={customer.status ?? "new"}
          disabled={readOnly || saving}
          onChange={(event) => update(event.target.value)}
          className="cursor-pointer appearance-none rounded-full py-2 pr-8 pl-3 text-xs font-semibold disabled:opacity-60"
        >
          {customerStatuses.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3"
          size={13}
        />
      </div>
      {failed && (
        <p role="alert" className="mt-1 text-xs text-red-800">
          Status update failed. Retry.
        </p>
      )}
    </div>
  );
}
