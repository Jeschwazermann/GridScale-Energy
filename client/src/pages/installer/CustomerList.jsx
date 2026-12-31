import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowUpRight, Plus, Search, UserPlus } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/useAuth";
import { customerStatuses } from "../../constants/customerStatuses";
import { formatDate, formatNaira } from "../../utils/formatters";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "../../components/installer/ui";
import CustomerForm from "../../components/installer/customers/CustomerForm";
import CustomerStatus from "../../components/installer/customers/CustomerStatus";

const pageSize = 10;
const filters = [{ id: "all", label: "All" }, ...customerStatuses];
const savings = (row) =>
  row.assessments?.[0]?.results?.comparison?.savingsPerYear;

const orders = {
  newest: (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  oldest: (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  name: (a, b) => a.name.localeCompare(b.name),
  savings: (a, b) => (savings(b) ?? -Infinity) - (savings(a) ?? -Infinity),
};

function CustomerRow({ customer, onStatus }) {
  const value = savings(customer);
  const path = `/installer/customers/${customer.id}`;
  return (
    <li className="grid grid-cols-2 items-center gap-4 py-5 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
      <Link
        to={path}
        className="col-span-2 flex min-w-0 items-center gap-3 hover:text-teal-700 xl:col-span-1"
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 font-semibold text-teal-800"
        >
          {customer.name.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{customer.name}</p>
          <p className="ui-caption truncate">
            {customer.phone || customer.email}
          </p>
        </div>
      </Link>
      <div className="truncate">{customer.state || "No location"}</div>
      <CustomerStatus customer={customer} onSaved={onStatus} />
      <div>
        <p className="ui-caption xl:hidden">Est. yearly savings</p>
        <p className="font-semibold">
          {value == null ? "—" : formatNaira(value, { compact: true })}
        </p>
      </div>
      <div className="text-gray-500">
        <p className="ui-caption xl:hidden">Added</p>
        {formatDate(customer.created_at)}
      </div>
      <Link
        to={path}
        aria-label={`Open ${customer.name}`}
        className="col-span-2 flex items-center gap-1 font-medium text-teal-700 xl:col-span-1"
      >
        <span className="xl:hidden">Open customer</span>
        <ArrowUpRight size={18} />
      </Link>
    </li>
  );
}

export default function CustomerList() {
  const readOnly = useOutletContext()?.readOnly;
  const { user } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const rows = [];
      try {
        do {
          const { data, count, error } = await supabase
            .from("customers")
            .select(
              "id,name,email,phone,state,lga,status,created_at,assessments(results,created_at)",
              { count: "exact" },
            )
            .eq("installer_id", user.id)
            .order("id")
            .range(rows.length, rows.length + 499)
            .order("created_at", {
              referencedTable: "assessments",
              ascending: false,
            })
            .limit(1, { referencedTable: "assessments" })
            .abortSignal(signal);
          if (signal.aborted) return;
          if (error) throw error;
          rows.push(...data);
          if (!data.length || rows.length >= count) break;
        } while (!signal.aborted);
        setCustomers(rows);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [user.id, revision]);

  function reset() {
    setSearch("");
    setStatus("all");
    setPage(1);
  }

  const query = search.trim().toLowerCase();
  const matches = customers.filter((row) =>
    [row.name, row.email, row.phone, row.state, row.lga].some((field) =>
      field?.toLowerCase().includes(query),
    ),
  );
  const rows = matches
    .filter((row) => status === "all" || row.status === status)
    .sort(orders[sort]);
  const current = Math.min(
    page,
    Math.max(1, Math.ceil(rows.length / pageSize)),
  );
  const start = (current - 1) * pageSize;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title="Customers"
        description={
          loading || failed ? undefined : `${customers.length} customer records`
        }
        action={
          !readOnly && (
            <div className="flex flex-wrap gap-2">
              <Button
                as={Link}
                variant="secondary"
                to="/installer/new-assessment"
              >
                <Plus size={16} />
                New assessment
              </Button>
              <Button
                disabled={loading || failed}
                onClick={() => setAdding(true)}
              >
                <UserPlus size={16} />
                Add customer
              </Button>
            </div>
          )
        }
      />
      {failed ? (
        <ErrorState
          onRetry={() => {
            setFailed(false);
            setLoading(true);
            setRevision(revision + 1);
          }}
        >
          Couldn’t load customers. Check your connection and retry.
        </ErrorState>
      ) : loading ? (
        <div role="status">
          <span className="sr-only">Loading customers</span>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="relative w-full max-w-md">
              <Search
                size={17}
                className="absolute top-3.5 left-3 text-gray-500"
              />
              <input
                type="search"
                aria-label="Search customers"
                placeholder="Name, phone, email or location"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="ui-input pl-10"
              />
            </label>
            <select
              className="ui-input w-auto text-sm"
              aria-label="Sort customers"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="savings">Highest savings</option>
            </select>
          </div>
          <div
            role="group"
            aria-label="Filter by status"
            className="my-4 flex flex-wrap gap-1"
          >
            {filters.map(({ id, label }) => (
              <button
                key={id}
                aria-pressed={status === id}
                onClick={() => {
                  setStatus(id);
                  setPage(1);
                }}
                className="cursor-pointer rounded-lg px-3 py-2.5 text-xs font-medium text-gray-500 hover:bg-gray-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"
              >
                {label} ·{" "}
                {id === "all"
                  ? matches.length
                  : matches.filter((row) => row.status === id).length}
              </button>
            ))}
          </div>
          {!rows.length ? (
            <EmptyState
              title={
                customers.length ? "No matching customers" : "No customers yet"
              }
              action={
                customers.length ? (
                  <Button variant="secondary" onClick={reset}>
                    Clear filters
                  </Button>
                ) : (
                  !readOnly && (
                    <Button onClick={() => setAdding(true)}>
                      Create your first customer
                    </Button>
                  )
                )
              }
            />
          ) : (
            <>
              <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_18px] gap-4 border-y border-gray-100 py-3 text-xs font-medium text-gray-500 xl:grid">
                <span>Customer</span>
                <span>State</span>
                <span>Status</span>
                <span>Est. yearly savings</span>
                <span>Added</span>
              </div>
              <ul className="divide-y divide-gray-100">
                {rows.slice(start, start + pageSize).map((row) => (
                  <CustomerRow
                    key={row.id}
                    customer={row}
                    onStatus={(value) =>
                      setCustomers((prev) =>
                        prev.map((item) =>
                          item.id === row.id
                            ? { ...item, status: value }
                            : item,
                        ),
                      )
                    }
                  />
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                <p role="status" className="ui-caption">
                  {start + 1}–{Math.min(start + pageSize, rows.length)} of{" "}
                  {rows.length}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={start + pageSize >= rows.length}
                    onClick={() => setPage(current + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      )}
      {!readOnly && adding && (
        <CustomerForm
          onClose={() => setAdding(false)}
          onSaved={(row) => {
            reset();
            setSort("newest");
            setCustomers((prev) => [row, ...prev]);
          }}
        />
      )}
    </div>
  );
}
