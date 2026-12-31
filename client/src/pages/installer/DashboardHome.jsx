import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Plus, Settings, Users } from "lucide-react";
import { useInstallerStats } from "../../hooks/useInstallerStats";
import { useAuth } from "../../contexts/useAuth";
import { claimLead } from "../../services/installerApi";
import {
  Button,
  ErrorState,
  PageHeader,
  Skeleton,
} from "../../components/installer/ui";
import {
  Metrics,
  ActivityChart,
  CustomerChart,
} from "../../components/installer/dashboard/Overview";
import {
  RecentCustomers,
  RecentLeads,
} from "../../components/installer/dashboard/Worklists";

function DashboardLoading() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading dashboard</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((key) => (
          <Skeleton key={key} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-72" />
      <Skeleton className="h-48" />
    </div>
  );
}

export default function DashboardHome() {
  const { refreshLeads } = useOutletContext();
  const { profile } = useAuth();
  const { data, loading, error, refetch } = useInstallerStats();
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState("");
  const now = new Date();
  const hour = Number(
    now.toLocaleTimeString("en-GB", {
      timeZone: "Africa/Lagos",
      hour: "2-digit",
    }),
  );
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = profile?.contact_name?.trim().split(/\s+/)[0];
  const date = now.toLocaleDateString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "full",
  });

  async function handleClaim(lead) {
    if (pending != null || loading) return;
    setPending(lead.id);
    setFeedback("");
    try {
      await claimLead(lead.id);
      setFeedback(`You claimed ${lead.name}. Find them in Leads.`);
    } catch (err) {
      setFeedback(
        err.response?.status === 409
          ? "This lead is no longer available."
          : "Couldn’t confirm the claim. Check your claimed leads before trying again.",
      );
    } finally {
      refreshLeads();
      refetch();
      setPending(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title={firstName ? `${greeting}, ${firstName}` : greeting}
        description={[profile?.company_name, date].filter(Boolean).join(" · ")}
        action={
          <Button as={Link} to="/installer/new-assessment">
            <Plus size={17} aria-hidden="true" /> New assessment
          </Button>
        }
      />
      {loading && !data && <DashboardLoading />}
      {error && !loading && <ErrorState onRetry={refetch}>{error}</ErrorState>}
      {data && (
        <>
          <Metrics data={data} />
          <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
            <ActivityChart months={data.months} />
            <CustomerChart data={data} />
            <RecentCustomers customers={data.recentCustomers} />
            <RecentLeads
              leads={data.newLeads}
              pending={loading ? true : pending}
              feedback={feedback}
              onClaim={handleClaim}
            />
          </div>
          <nav aria-label="Quick actions" className="flex flex-wrap gap-3">
            <Button as={Link} variant="secondary" to="/installer/customers">
              <Users size={16} /> Manage customers
            </Button>
            <Button as={Link} variant="secondary" to="/installer/settings">
              <Settings size={16} /> Edit company profile
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}
