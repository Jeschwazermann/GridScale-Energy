import { useState } from "react";
import { useAuth } from "../../../contexts/useAuth";
import { supabase } from "../../../lib/supabase";
import { NIGERIA_LGAS, NIGERIA_STATES } from "../../../constants/nigerianData";
import { Button, Input, Modal, Select } from "../ui";

export default function CustomerForm({ customer, onSaved, onClose }) {
  const { user } = useAuth();
  const [state, setState] = useState(customer?.state ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const areas = NIGERIA_LGAS[state] ?? [];

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const read = (field) => fields.get(field)?.trim() || null;
    const record = {
      name: read("name"),
      phone: read("phone"),
      email: read("email"),
      state,
      lga: read("lga"),
      address: read("address"),
    };
    if (!record.name || !record.phone || !state) {
      setError("Enter a name, phone number and state.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const table = supabase.from("customers");
      const query = customer
        ? table
            .update({ ...record, updated_at: new Date().toISOString() })
            .eq("id", customer.id)
            .eq("installer_id", user.id)
        : table.insert({ ...record, installer_id: user.id, status: "new" });
      const { data, error } = await query.select().single();
      if (error || !data) throw error;
      onSaved(data);
      onClose();
    } catch {
      setError("Couldn’t save this customer. Check the details and try again.");
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={customer ? "Edit customer" : "Add customer"}
      onClose={() => !saving && onClose()}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <Input
          label="Customer name"
          name="name"
          required
          defaultValue={customer?.name}
        />
        <Input
          label="Phone number"
          type="tel"
          name="phone"
          required
          defaultValue={customer?.phone}
        />
        <Input
          label="Email (optional)"
          type="email"
          name="email"
          defaultValue={customer?.email}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            name="state"
            label="State"
            value={state}
            required
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">Select state</option>
            {state && !NIGERIA_STATES.includes(state) && (
              <option>{state}</option>
            )}
            {NIGERIA_STATES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
          <Select
            key={state}
            name="lga"
            label="LGA (optional)"
            disabled={!state}
            defaultValue={state === customer?.state ? (customer.lga ?? "") : ""}
          >
            <option value="">Select LGA</option>
            {state === customer?.state &&
              customer.lga &&
              !areas.includes(customer.lga) && <option>{customer.lga}</option>}
            {areas.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
        </div>
        <Input
          label="Street address (optional)"
          name="address"
          defaultValue={customer?.address}
        />
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : customer ? "Save changes" : "Create customer"}
        </Button>
      </form>
    </Modal>
  );
}
