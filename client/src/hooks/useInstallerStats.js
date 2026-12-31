import { useState, useEffect, useReducer } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/useAuth";

const lagos = { timeZone: "Africa/Lagos" };
const monthKey = new Intl.DateTimeFormat("en-US", {
  ...lagos,
  month: "numeric",
  year: "numeric",
});
const monthLabel = new Intl.DateTimeFormat("en-NG", {
  ...lagos,
  month: "short",
});

export function assessmentMonths(now) {
  const [month, year] = monthKey.format(now).split("/").map(Number);
  return Array.from({ length: 6 }, (_, index) => {
    // Lagos midnight is 23:00 UTC on the preceding day.
    const start = new Date(Date.UTC(year, month - 6 + index, 1, -1));
    return {
      start: start.toISOString(),
      label: monthLabel.format(start),
      count: 0,
    };
  });
}

async function checked(request, signal) {
  const response = await request.abortSignal(signal);
  if (response.error) throw response.error;
  return response;
}

// Page narrow columns so large portfolios aren't truncated by the server row limit.
async function scan(query, visit, signal) {
  let offset = 0;
  while (true) {
    const { data, count } = await checked(
      query()
        .order("id")
        .range(offset, offset + 999),
      signal,
    );
    for (const row of data) visit(row);
    offset += data.length;
    if (!data.length || offset >= count) return;
  }
}

async function loadDashboard(userId, signal) {
  const months = assessmentMonths(new Date());
  const statuses = {
    new: 0,
    quoted: 0,
    follow_up: 0,
    converted: 0,
    lost: 0,
    other: 0,
  };
  const [customers, leads, quotes] = await Promise.all([
    checked(
      supabase
        .from("customers")
        .select(
          "id,name,state,status,created_at,assessments(results,created_at)",
        )
        .eq("installer_id", userId)
        .order("created_at", { ascending: false })
        .limit(5)
        .order("created_at", {
          referencedTable: "assessments",
          ascending: false,
        })
        .limit(1, { referencedTable: "assessments" }),
      signal,
    ),
    checked(
      supabase
        .from("gs_market_leads")
        .select("id,name,phone,state,lga,created_at,calculator_result", {
          count: "exact",
        })
        .is("claimed_by", null)
        .order("created_at", { ascending: false })
        .limit(5),
      signal,
    ),
    checked(
      supabase
        .from("quotations")
        .select("id", { count: "exact", head: true })
        .eq("installer_id", userId)
        .in("status", ["sent", "accepted"]),
      signal,
    ),
    scan(
      () =>
        supabase
          .from("customers")
          .select("status", { count: "exact" })
          .eq("installer_id", userId),
      ({ status }) => {
        statuses[Object.hasOwn(statuses, status) ? status : "other"]++;
      },
      signal,
    ),
    scan(
      () =>
        supabase
          .from("assessments")
          .select("created_at", { count: "exact" })
          .eq("installer_id", userId)
          .gte("created_at", months[0].start),
      ({ created_at }) => {
        const bucket = months.findLast(
          (month) => Date.parse(created_at) >= Date.parse(month.start),
        );
        if (bucket) bucket.count++;
      },
      signal,
    ),
  ]);
  return {
    userId,
    months,
    statuses,
    totalCustomers: Object.values(statuses).reduce(
      (sum, count) => sum + count,
      0,
    ),
    activePipeline: statuses.quoted + statuses.follow_up,
    quotationsSent: quotes.count,
    newLeadsCount: leads.count,
    recentCustomers: customers.data,
    newLeads: leads.data,
  };
}

export function useInstallerStats() {
  const { user } = useAuth();
  const [revision, refetch] = useReducer((value) => value + 1, 0);
  const [result, setResult] = useState(null);
  const userId = user.id;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadDashboard(userId, signal).then(
      (data) => {
        if (!signal.aborted) setResult({ userId, revision, data });
      },
      () => {
        if (!signal.aborted)
          setResult({
            userId,
            revision,
            error:
              "Couldn’t refresh the dashboard. Check your connection and retry.",
          });
      },
    );
    return () => controller.abort();
  }, [userId, revision]);

  const current = result?.userId === userId ? result : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: current?.revision !== revision,
    refetch,
  };
}
