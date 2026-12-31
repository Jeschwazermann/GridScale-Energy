import Equipment from "../installer/Equipment";
import AccessGrant from "./AccessGrant";
import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  KeyRound,
  ArrowLeftRight,
  ChartNoAxesCombined,
  ClipboardCheck,
  Headphones,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  Sun,
  Users,
  X,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "../../contexts/useAuth";
import { adminApi } from "../../services/installerApi";
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
} from "../../components/installer/ui";
import { formatNaira } from "../../utils/formatters";
import { Queue } from "../installer/VerificationPage";

const money = (kobo) => (kobo == null ? "—" : formatNaira(kobo / 100));
const time = (value) =>
  value
    ? new Date(value).toLocaleString("en-GB", {
        timeZone: "Africa/Lagos",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const labels = {
  overview: "Overview",
  equipment: "Equipment",
  access: "Installer access",
  marketplace: "Marketplace",
  customers: "Customers",
  transactions: "Transactions",
  deliveries: "Report delivery",
  complaints: "Complaints",
  review: "Installer review",
};
const statusTone = {
  paid: "success",
  failed: "danger",
  unconfirmed: "warning",
};

function Breakdown({ title, values }) {
  return (
    <Card>
      <h2 className="ui-title">{title}</h2>
      <dl className="mt-3 divide-y divide-slate-100">
        {Object.entries(values).map(([label, value]) => (
          <div
            key={label}
            className="flex flex-wrap justify-between gap-2 py-2 text-sm"
          >
            <dt className="text-slate-600">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Overview({ data: d, open }) {
  const { plans } = d;
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Live gross payments", d.gross],
          ["Live this month", d.month],
          ["Monthly plan value", d.mrr],
        ].map(([title, value], i) => (
          <div
            key={title}
            className={
              "rounded-2xl p-5 " +
              (i
                ? "border border-slate-200 bg-white"
                : "bg-teal-950 text-white")
            }
          >
            <p className="text-sm">{title}</p>
            <strong className="mt-2 block break-all text-2xl tabular-nums">
              {money(value)}
            </strong>
          </div>
        ))}
      </div>
      <p className="ui-caption">
        Live payments exclude test and unclassified charges and are shown before
        fees and refunds. Monthly plan value uses current prices for active
        workspaces with a verified live charge.
      </p>
      <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <span>
          Test payments · <strong>{money(d.test)}</strong>
        </span>
        <span>
          Unclassified payments · <strong>{money(d.unclassified)}</strong>
        </span>
        <button
          className="cursor-pointer font-semibold text-teal-800 hover:underline"
          onClick={() => open("transactions")}
        >
          View transactions
        </button>
      </div>
      <div
        className={
          "grid gap-3 sm:grid-cols-2 " +
          (d.reviewer ? "xl:grid-cols-5" : "xl:grid-cols-4")
        }
      >
        {[
          [d.complaints, "Open complaints", "complaints"],
          [d.deliveries, "Reports awaiting delivery", "deliveries"],
          [d.failures, "Failed payments", "transactions", "failed"],
          [
            d.unconfirmed,
            "Unconfirmed checkouts",
            "transactions",
            "unconfirmed",
          ],
          ...(d.reviewer ? [[d.review, "Awaiting review", "review"]] : []),
        ].map(([count, title, section, filter]) => (
          <button
            key={title}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left text-sm hover:border-teal-600 hover:bg-teal-50"
            onClick={() => open(section, filter)}
          >
            {title}
            <Badge tone={count ? "warning" : "neutral"}>{count}</Badge>
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <PaymentMix data={d} />
        <PlanChart plans={plans} />
      </div>
      <Button variant="secondary" onClick={() => open("marketplace")}>
        Explore marketplace <ArrowUpRight size={16} />
      </Button>
    </div>
  );
}

function PaymentMix({ data }) {
  const items = [
    ["Energy reports", data.reports, "#087f65"],
    ["Installer plans", data.subscriptions, "#536ac4"],
    ["Quote comparisons", data.comparisons, "#e99b20"],
  ];
  const total = items.reduce((sum, [, value]) => sum + value, 0);
  const share = (value) => (total ? (100 * value) / total : 0);
  const first = share(data.reports);
  const second = first + share(data.subscriptions);
  const background = total
    ? `conic-gradient(#087f65 0 ${first}%,#536ac4 ${first}% ${second}%,#e99b20 ${second}% 100%)`
    : "#e2e8f0";
  return (
    <Card className="min-w-0">
      <h2 className="ui-title">Live payment breakdown</h2>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-5">
        <div
          className="grid size-32 shrink-0 place-items-center rounded-full"
          style={{ background }}
          aria-hidden="true"
        >
          <div className="grid size-24 place-items-center rounded-full bg-white text-xs text-slate-500">
            {total ? "All time" : "No payments"}
          </div>
        </div>
        <dl className="min-w-44 flex-1 space-y-4">
          {items.map(([label, value, color]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2">
              <dt>
                <span
                  className="mr-2 inline-block size-2.5 rounded-full"
                  style={{ background: color }}
                />
                {label}
              </dt>
              <dd className="font-semibold">{money(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

function PlanChart({ plans }) {
  const values = [
    ["Active trials", plans.trial],
    ["Complimentary", plans.complimentary ?? 0],
    ["Solo", plans.solo],
    ["Team", plans.team],
  ];
  const total = values.reduce((sum, [, value]) => sum + value, 0);
  return (
    <Card>
      <h2 className="ui-title">Active installer workspaces</h2>
      <dl className="my-5 space-y-4">
        {values.map(([label, value]) => (
          <div
            key={label}
            className="grid grid-cols-[7rem_1fr_auto] items-center gap-3"
          >
            <dt>{label}</dt>
            <dd className="flex items-center gap-3 font-semibold col-span-2">
              <span
                aria-hidden="true"
                className="h-2 flex-1 rounded-full bg-slate-100"
              >
                <span
                  className="block h-full rounded-full bg-teal-700"
                  style={{ width: (total ? (100 * value) / total : 0) + "%" }}
                />
              </span>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="ui-caption border-t border-slate-100 pt-3">
        {plans.eligible} eligible for leads · {plans.suspended} suspended
      </p>
    </Card>
  );
}

function Marketplace({ data: { leads, quotes, alerts } }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Breakdown
        title="Local introductions"
        values={{
          "Consented enquiries": leads.total,
          Open: leads.open,
          Assigned: leads.claimed,
          Contacted: leads.contacted,
          "Converted to customer": leads.converted,
          "Closed after timeout": leads.expired,
          "Failed alerts": alerts,
        }}
      />
      <Breakdown
        title="Quotation comparisons"
        values={{
          Requests: quotes.total,
          "Submitted quotes": quotes.offers,
          "Paid comparisons": quotes.paid,
          "Installer selected": quotes.selected,
          "Cancelled requests": quotes.cancelled,
        }}
      />
    </div>
  );
}

function Complaint({ row, reviewer, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  async function resolve(e) {
    e.preventDefault();
    const notes = new FormData(e.currentTarget).get("resolution");
    setBusy(true);
    try {
      await adminApi.resolve(row.id, notes);
      reload();
    } catch (err) {
      setError(err.response?.data?.error || "Could not save the resolution.");
      setBusy(false);
    }
  }
  return (
    <article className="space-y-3 border-t border-slate-200 py-5 wrap-anywhere">
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{row.email}</strong>
        <span className="ui-caption">{time(row.created_at)}</span>
      </div>
      <p className="ui-caption">{row.subject}</p>
      <p className="whitespace-pre-wrap">{row.message}</p>
      {row.workspace_id && (
        <p>
          {row.business || row.workspace_id} · {row.verification}
        </p>
      )}
      {row.resolved_at ? (
        <p className="rounded-lg bg-teal-50 p-3">
          Resolved {time(row.resolved_at)} · {row.resolution}
        </p>
      ) : (
        <>
          {row.verification === "approved" && reviewer && (
            <Button variant="secondary" onClick={() => setReview(!review)}>
              {review ? "Hide installer" : "Review linked installer"}
            </Button>
          )}
          {review && <Queue workspace={row.workspace_id} onDecision={reload} />}
          <form onSubmit={resolve} className="space-y-3">
            <Input
              label="Internal resolution"
              name="resolution"
              required
              minLength={3}
              maxLength={1000}
              hint="Record the action taken. These notes stay private."
            />
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy} type="submit">
              Resolve complaint
            </Button>
          </form>
        </>
      )}
    </article>
  );
}

function Payment({ row }) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-4">
      <div className="min-w-0 space-y-1 wrap-anywhere">
        <p className="font-semibold">{row.email || "Unmatched invoice"}</p>
        <p className="text-sm">
          <span className="capitalize">{row.product}</span>
          {row.renewal ? " renewal" : ""} · {time(row.occurred_at)}
        </p>
        <p className="ui-caption">{row.reference}</p>
      </div>
      <div className="flex items-center gap-3">
        <strong>{money(row.amount)}</strong>
        <Badge>{row.mode || "unknown"}</Badge>
        <Badge tone={statusTone[row.status]}>{row.status}</Badge>
      </div>
    </article>
  );
}

function Records({ section, reviewer, refresh }) {
  const [query, setQuery] = useSearchParams();
  const status = query.get("status");
  const filter =
    (section === "transactions" && Object.hasOwn(statusTone, status)) ||
    (section === "complaints" && status === "resolved")
      ? status
      : "";
  const [params, setParams] = useState({ section, page: 0, search: "" });
  const [result, setResult] = useState(null);
  const [customer, setCustomer] = useState(null);
  const { page } = params;
  function update(patch = {}) {
    setResult(null);
    setParams({ ...params, ...patch });
  }
  useEffect(() => {
    let active = true;
    adminApi
      .records({ ...params, filter })
      .then((r) => {
        if (active) setResult(r.data);
      })
      .catch(() => {
        if (active) setResult(false);
      });
    return () => {
      active = false;
    };
  }, [params, filter]);
  const transactions = section === "transactions";
  const complaints = section === "complaints";
  const reload = () => {
    update({ page: 0 });
    refresh();
  };
  return (
    <Card className="min-w-0 space-y-4">
      {customer && (
        <h2 className="ui-title wrap-anywhere">
          {customer.name} · {customer.email}
        </h2>
      )}
      {customer ? (
        <Button
          variant="secondary"
          onClick={() => {
            setCustomer(null);
            update({ section, page: 0, consumer: undefined, search: "" });
          }}
        >
          Back to customers
        </Button>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            update({
              page: 0,
              search: new FormData(e.currentTarget).get("search"),
            });
          }}
        >
          <Input
            label={transactions ? "Exact email or reference" : "Exact email"}
            name="search"
            type="search"
            maxLength={254}
            defaultValue={params.search}
          />
          {(transactions || complaints) && (
            <Select
              label="Status"
              value={filter}
              onChange={(e) => {
                setQuery(e.target.value ? { status: e.target.value } : {}, {
                  replace: true,
                });
                update({ page: 0 });
              }}
            >
              {transactions ? (
                <>
                  <option value="">All transactions</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                  <option value="unconfirmed">Unconfirmed</option>
                </>
              ) : (
                <>
                  <option value="">Open</option>
                  <option value="resolved">Resolved</option>
                </>
              )}
            </Select>
          )}
          <Button type="submit">Search</Button>
        </form>
      )}
      {section === "access" && (
        <p className="ui-caption">
          Grants cover tools for one user. They never unlock marketplace leads
          or start billing. Trial extensions add up to 30 days. Complimentary
          grants add up to 365 days from today or the current complimentary
          expiry, whichever is later.
        </p>
      )}
      {section === "deliveries" && (
        <p className="ui-caption">
          Paid reports with a failed attempt or no email acceptance after five
          minutes. The worker retries automatically.
        </p>
      )}
      {transactions && (
        <p className="ui-caption">
          Failed invoices remain in history even after a later successful
          payment. Unconfirmed includes abandoned checkouts.
        </p>
      )}
      {result === null ? (
        <p role="status">Loading…</p>
      ) : result === false ? (
        <Button onClick={() => update()}>Retry loading records</Button>
      ) : (
        <>
          {!result.rows.length && <p>No matching records.</p>}
          {result.rows.map((row) => {
            if (params.section === "transactions")
              return <Payment key={row.reference} row={row} />;
            if (section === "access")
              return <AccessGrant key={row.id} row={row} reload={reload} />;
            if (complaints)
              return (
                <Complaint
                  key={row.id}
                  row={row}
                  reviewer={reviewer}
                  reload={reload}
                />
              );
            if (section === "customers")
              return (
                <article
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-3"
                >
                  <div className="wrap-anywhere">
                    <strong>{row.name}</strong>
                    <p>{row.email}</p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setCustomer(row);
                      update({
                        section: "transactions",
                        consumer: row.id,
                        page: 0,
                        search: "",
                      });
                    }}
                  >
                    Payment history
                  </Button>
                </article>
              );
            return (
              <article
                key={row.reference}
                className="space-y-2 border-t border-slate-200 py-4 wrap-anywhere"
              >
                <strong>{row.email}</strong>{" "}
                <Badge tone={row.failed_at ? "danger" : "warning"}>
                  {row.failure_stage || "Delayed"}
                </Badge>
                <p className="ui-caption">{row.reference}</p>
                <p className="text-sm">
                  Paid {time(row.paid_at)} · Last failure {time(row.failed_at)}{" "}
                  · Retry due {time(row.retry_at)}
                </p>
              </article>
            );
          })}
          {(page > 0 || result.more) && (
            <div className="flex items-center gap-4">
              <Button
                variant="secondary"
                disabled={!page}
                onClick={() => update({ page: page - 1 })}
              >
                Previous
              </Button>
              Page {page + 1}
              <Button
                variant="secondary"
                disabled={!result.more}
                onClick={() => update({ page: page + 1 })}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

const icons = {
  equipment: Sun,
  overview: LayoutDashboard,
  access: KeyRound,
  marketplace: ChartNoAxesCombined,
  customers: Users,
  transactions: ArrowLeftRight,
  deliveries: Mail,
  complaints: Headphones,
  review: ClipboardCheck,
};
const path = (id) => (id === "overview" ? "/admin" : "/admin/" + id);

function Navigation({ section, reviewer, user, signOut }) {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(false);
  const navigate = useNavigate();
  async function logout() {
    try {
      await signOut();
      navigate("/installer/login", { replace: true });
    } catch {
      setError(true);
    }
  }
  const item =
    "flex items-center gap-3 rounded-xl px-3 py-3 font-medium hover:bg-white/10";
  return (
    <aside className="flex flex-col bg-[#0c241f] px-4 py-4 text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:py-7">
      <div className="flex items-center justify-between px-2">
        <Link
          to="/admin"
          className="flex items-center gap-3"
          onClick={() => setExpanded(false)}
        >
          <span className="rounded-xl bg-emerald-300 p-2 text-teal-950">
            <Sun aria-hidden="true" />
          </span>
          <span className="font-semibold text-base">
            GridScale Africa
            <span className="block text-xs font-normal text-emerald-100/75">
              Administration
            </span>
          </span>
        </Link>
        <button
          className="cursor-pointer p-2 lg:hidden"
          aria-label="Administration menu"
          aria-controls="admin-links"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X /> : <Menu />}
        </button>
      </div>
      <div
        id="admin-links"
        className={(expanded ? "flex" : "hidden") + " flex-1 flex-col lg:flex"}
      >
        <nav aria-label="Administration" className="mt-6 space-y-1">
          {Object.entries(labels)
            .filter(([id]) => id !== "review" || reviewer)
            .map(([id, label]) => {
              const Icon = icons[id];
              return (
                <Link
                  key={id}
                  to={path(id)}
                  aria-current={section === id ? "page" : undefined}
                  onClick={() => setExpanded(false)}
                  className={
                    item +
                    " aria-[current=page]:bg-emerald-300/15 aria-[current=page]:text-emerald-200"
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
        </nav>
        <div className="mt-auto pt-6">
          <Link to="/installer/dashboard" className={item}>
            <ArrowUpRight size={18} />
            Installer portal
          </Link>
          <p className="mt-3 truncate border-t border-white/15 px-3 pt-4 text-xs text-emerald-100/80">
            {user.email}
          </p>
          <button onClick={logout} className={item + " w-full cursor-pointer"}>
            <LogOut size={18} />
            Sign out
          </button>
          {error && <p role="alert">Sign out failed. Please retry.</p>}
        </div>
      </div>
    </aside>
  );
}

export default function AdminPage() {
  const { user, signOut } = useAuth();
  return <Workspace key={user.id} user={user} signOut={signOut} />;
}

function Workspace({ user, signOut }) {
  const { section = "overview" } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    adminApi
      .overview()
      .then((r) => {
        if (active) setData(r.data);
      })
      .catch((e) => {
        if (active) setData(e.response?.status === 403 ? "denied" : false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const refresh = () => setRevision((n) => n + 1);
  if (!data || data === "denied")
    return (
      <main className="installer grid min-h-dvh place-items-center p-5">
        <Card className="space-y-4">
          {data === null ? (
            <p role="status">Loading administration…</p>
          ) : (
            <>
              {data === "denied" ? (
                <p role="alert">Platform administrator access required.</p>
              ) : (
                <Button onClick={refresh}>Retry loading administration</Button>
              )}
              <Link className="block underline" to="/installer/dashboard">
                Return to installer portal
              </Link>
            </>
          )}
        </Card>
      </main>
    );
  if (
    !Object.hasOwn(labels, section) ||
    (section === "review" && !data.reviewer)
  )
    return <Navigate to="/admin" replace />;
  function open(id, status) {
    navigate(path(id) + (status ? "?status=" + status : ""));
  }
  return (
    <div className="installer min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Navigation
        key={section}
        section={section}
        reviewer={data.reviewer}
        user={user}
        signOut={signOut}
      />
      <main className="mx-auto min-w-0 w-full max-w-7xl space-y-6 px-4 py-6 sm:px-8 lg:py-9">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="ui-caption">Platform administration · WAT</p>
            <h1>{labels[section]}</h1>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setRefreshKey((n) => n + 1);
              refresh();
            }}
          >
            <RefreshCw size={16} /> Refresh
          </Button>
        </header>
        {section === "equipment" ? (
          <Equipment key={refreshKey} shared />
        ) : section === "overview" ? (
          <Overview data={data} open={open} />
        ) : section === "marketplace" ? (
          <Marketplace data={data} />
        ) : section === "review" ? (
          <Queue key={refreshKey} onDecision={refresh} />
        ) : (
          <Records
            key={section + refreshKey}
            section={section}
            reviewer={data.reviewer}
            refresh={refresh}
          />
        )}
      </main>
    </div>
  );
}
