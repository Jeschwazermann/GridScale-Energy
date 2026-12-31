import { InstallerComparisons } from "../QuoteComparisons";
import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import {
  ArrowRight,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  UserPlus,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/useAuth";
import {
  claimLead,
  convertLead,
  contactLead,
} from "../../services/installerApi";
import { formatDate, formatNaira } from "../../utils/formatters";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from "../../components/installer/ui";

const stages = {
  new: { label: "Available", tone: "warning", empty: "No new quote requests" },
  claimed: {
    label: "Claimed",
    tone: "info",
    empty: "You haven’t claimed any leads yet",
  },
  converted: {
    label: "Converted",
    tone: "success",
    empty: "No leads converted yet",
  },
  lost: { label: "Lost", tone: "neutral", empty: "No lost leads" },
};

function LeadCard({ lead, pending, act }) {
  const stage = stages[lead.status];
  const savings = lead.calculator_result?.comparison?.savingsPerYear;
  const location = [lead.lga, lead.state].filter(Boolean).join(", ");
  const isNew = lead.status === "new";
  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="ui-title wrap-anywhere">{lead.name}</h2>
          <p className="ui-caption mt-1">
            Requested {formatDate(lead.created_at)}
          </p>
        </div>
        <Badge tone={stage.tone}>{stage.label}</Badge>
      </div>
      <div className="space-y-2 text-gray-500">
        {location && (
          <p className="flex items-center gap-2">
            <MapPin size={15} />
            {location}
          </p>
        )}
        {lead.phone && (
          <a
            className="flex items-center gap-2 hover:underline"
            href={`tel:${lead.phone}`}
          >
            <Phone size={15} />
            {lead.phone}
          </a>
        )}
        {lead.email && (
          <a
            className="flex items-center gap-2 wrap-anywhere hover:underline"
            href={`mailto:${lead.email}`}
          >
            <Mail size={15} />
            {lead.email}
          </a>
        )}
      </div>
      {lead.status === "claimed" &&
        (lead.contacted_at ? (
          <p className="text-sm text-teal-800">Contact recorded</p>
        ) : (
          <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm">
            <p>
              After reaching out, record contact or convert this lead
              {lead.claimed_at
                ? " by " +
                  new Date(
                    Date.parse(lead.claimed_at) + 86400000,
                  ).toLocaleString("en-GB", { timeZone: "Africa/Lagos" }) +
                  " WAT"
                : ""}
              .
            </p>
            <Button
              variant="secondary"
              disabled={pending != null}
              onClick={() => act(lead, "contact")}
            >
              Mark contacted
            </Button>
          </div>
        ))}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <div>
          <p className="ui-caption">Est. yearly savings</p>
          <p className="mt-1 font-semibold">{formatNaira(savings)}</p>
        </div>
        {(isNew || lead.status === "claimed") && (
          <Button disabled={pending != null} onClick={() => act(lead)}>
            {pending === lead.id ? (
              isNew ? (
                "Claiming…"
              ) : (
                "Converting…"
              )
            ) : isNew ? (
              <>
                <UserPlus size={16} />
                Claim lead
              </>
            ) : (
              <>
                Convert to customer
                <ArrowRight size={16} />
              </>
            )}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function LeadsPage() {
  const { refreshLeads } = useOutletContext();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [active, setActive] = useState("new");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const rows = [];
        while (!signal.aborted) {
          const { data, error, count } = await supabase
            .from("gs_market_leads")
            .select(
              "id,name,phone,email,state,lga,created_at,status,claimed_by,claimed_at,contacted_at,calculator_result",
              { count: "exact" },
            )
            .or(`claimed_by.is.null,claimed_by.eq.${user.id}`)
            .order("created_at", { ascending: false })
            .order("id")
            .range(rows.length, rows.length + 499)
            .abortSignal(signal);
          if (signal.aborted) return;
          if (error) throw error;
          rows.push(...data);
          if (!data.length || rows.length >= count) break;
        }
        setLeads(
          rows.filter((lead) =>
            lead.status === "new"
              ? !lead.claimed_by
              : lead.claimed_by === user.id,
          ),
        );
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [user.id, revision]);

  useEffect(() => {
    if (pending != null) return;
    const refresh = () => {
      if (!document.hidden) setRevision((n) => n + 1);
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [pending]);

  function reload() {
    setLoading(true);
    setFailed(false);
    setRevision((value) => value + 1);
    refreshLeads();
  }

  async function act(lead, action) {
    if (pending != null) return;
    setPending(lead.id);
    setFeedback("");
    try {
      if (action === "contact") {
        const { data } = await contactLead(lead.id);
        setLeads((rows) =>
          rows.map((row) =>
            row.id === lead.id
              ? { ...row, contacted_at: data.contacted_at }
              : row,
          ),
        );
        setFeedback("Contact recorded.");
      } else if (lead.status === "new" && !lead.claimed_by) {
        const response = await claimLead(lead.id);
        setLeads((rows) =>
          rows.map((row) =>
            row.id === lead.id
              ? {
                  ...row,
                  ...response?.data,
                  status: "claimed",
                  claimed_by: user.id,
                }
              : row,
          ),
        );
        setActive("claimed");
        setFeedback(
          `You claimed ${lead.name}. You can now convert this lead to a customer.`,
        );
        refreshLeads();
      } else if (lead.claimed_by === user.id && lead.status === "claimed") {
        const { data } = await convertLead(lead.id);
        if (!data.customerId) throw new Error("Missing customer");
        navigate(`/installer/customers/${data.customerId}`);
      }
    } catch (err) {
      setFeedback(
        action === "contact"
          ? "Could not record contact. Check that the claim is still active."
          : lead.status === "claimed"
            ? "Couldn’t confirm conversion. Check Customers before trying again."
            : err.response?.status === 409
              ? "This lead is no longer available."
              : "Couldn’t confirm the claim. Check your claimed leads.",
      );
      reload();
    } finally {
      setPending(null);
    }
  }

  const search = query.trim().toLowerCase();
  const matches = leads.filter(
    (lead) =>
      !search ||
      [lead.name, lead.email, lead.phone, lead.state, lead.lga].some((field) =>
        field?.toLowerCase().includes(search),
      ),
  );
  const visible = matches.filter((lead) => lead.status === active);
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title="Leads"
        description="Claim a calculator request to follow up and create a customer record."
        action={
          <Button
            variant="secondary"
            disabled={loading || pending != null}
            onClick={() => {
              setFeedback("");
              reload();
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </Button>
        }
      />
      <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-950">
        Local enquiries are available to approved paying installers.{" "}
        <Link className="font-semibold underline" to="/installer/verification">
          Check verification
        </Link>
      </div>
      {import.meta.env.VITE_COMPARISONS_ENABLED === "true" && (
        <InstallerComparisons />
      )}
      {feedback && (
        <p
          role="status"
          className="rounded-xl border border-gray-100 bg-white p-4"
        >
          {feedback}
        </p>
      )}
      {failed ? (
        <ErrorState onRetry={reload}>
          Couldn’t load leads. Check your connection and retry.
        </ErrorState>
      ) : loading ? (
        <div role="status">
          Loading leads…
          <Skeleton className="mt-3 h-56" />
        </div>
      ) : (
        <>
          <div
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            role="group"
            aria-label="Lead status"
          >
            {Object.entries(stages).map(([key, stage]) => (
              <button
                key={key}
                aria-pressed={key === active}
                onClick={() => {
                  setActive(key);
                  setFeedback("");
                }}
                className="cursor-pointer rounded-2xl border border-gray-100 bg-white p-4 text-left font-medium hover:border-teal-600 aria-pressed:bg-(--forest) aria-pressed:text-white"
              >
                {stage.label}
                <span className="ui-metric mt-2 block">
                  {matches.filter((lead) => lead.status === key).length}
                </span>
              </button>
            ))}
          </div>
          <div className="max-w-lg">
            <Input
              label="Search leads"
              type="search"
              placeholder="Name, email, phone or location"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {visible.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {visible.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  pending={pending}
                  act={act}
                />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState
                title={
                  search ? "No matches in this stage" : stages[active].empty
                }
                action={
                  search && (
                    <Button variant="secondary" onClick={() => setQuery("")}>
                      Clear search
                    </Button>
                  )
                }
              />
            </Card>
          )}
        </>
      )}
    </div>
  );
}
