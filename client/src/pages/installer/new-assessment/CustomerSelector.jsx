import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../contexts/useAuth";
import CustomerForm from "../../../components/installer/customers/CustomerForm";
import {
  Button,
  ErrorState,
  Input,
  Skeleton,
} from "../../../components/installer/ui";

export default function CustomerSelector({
  customer,
  onSelect,
  initialId,
  error,
}) {
  const { user } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const list = [];
        while (!signal.aborted) {
          const { data, error, count } = await supabase
            .from("customers")
            .select("id,name,phone,state", { count: "exact" })
            .eq("installer_id", user.id)
            .order("name")
            .order("id")
            .range(list.length, list.length + 499)
            .abortSignal(signal);
          if (signal.aborted) return;
          if (error) throw error;
          list.push(...data);
          if (!data.length || list.length >= count) break;
        }
        setCustomers(list);
        const match = list.find((item) => item.id === initialId);
        if (match) onSelect(match);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [user.id, initialId, onSelect, retry]);

  if (loading) return <Skeleton className="h-40" />;
  if (failed)
    return (
      <ErrorState
        onRetry={() => {
          setFailed(false);
          setLoading(true);
          setRetry(retry + 1);
        }}
      >
        Couldn’t load customers.
      </ErrorState>
    );

  const matches = customers.filter((row) =>
    [row.name, row.phone, row.state].some((value) =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );

  return (
    <div className="space-y-4">
      <Button variant="secondary" onClick={() => setCreating(true)}>
        <UserPlus size={16} />
        Add customer
      </Button>
      {customers.length > 0 && (
        <Input
          label="Find a customer"
          type="search"
          placeholder="Name, phone or state"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {!matches.length && (
        <p>
          {customers.length
            ? "No matching customers."
            : "Add your first customer to start."}
        </p>
      )}
      <div className="max-h-80 space-y-2 overflow-y-auto p-1">
        {matches.map((row) => (
          <label
            key={row.id}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-100 p-3 has-checked:border-teal-600 has-checked:bg-teal-50"
          >
            <input
              className="size-4 shrink-0 accent-teal-700"
              type="radio"
              name="customer"
              checked={customer?.id === row.id}
              onChange={() => onSelect(row)}
            />
            <span className="min-w-0 wrap-anywhere font-medium">
              {row.name}
              <span className="ui-caption block">
                {[row.state, row.phone].filter(Boolean).join(" · ")}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-red-800">
          Select or add a customer to continue.
        </p>
      )}
      {creating && (
        <CustomerForm
          onClose={() => setCreating(false)}
          onSaved={(row) => {
            setCustomers([row, ...customers]);
            setQuery("");
            onSelect(row);
          }}
        />
      )}
    </div>
  );
}
