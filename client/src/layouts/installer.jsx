import { useWorkspaceAccess } from "../hooks/useWorkspaceAccess";
import AccessBanner from "../components/installer/AccessBanner";
import { Suspense, useEffect, useReducer, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/installer/Sidebar";
import Navigation from "../components/installer/Navigation";
import Topbar from "../components/installer/Topbar";
import ErrorBoundary from "../components/ErrorBoundary";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/useAuth";

export default function InstallerLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const access = useWorkspaceAccess(user.id);
  const [count, setCount] = useState(null);
  const [revision, refreshLeads] = useReducer((n) => n + 1, 0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  useEffect(() => {
    function revealField() {
      const field = document.activeElement;
      if (
        !field?.matches("#workspace :is(input, textarea, select)") ||
        field.closest("dialog")
      )
        return;
      const { top, bottom } = field.getBoundingClientRect();
      const header = document.querySelector(".installer > header");
      const tabs = document.querySelector(".portal-tabs");
      if (
        top < header.offsetHeight ||
        bottom > window.innerHeight - tabs.offsetHeight
      ) {
        field.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
    window.addEventListener("resize", revealField);
    document.addEventListener("focusin", revealField);
    return () => {
      window.removeEventListener("resize", revealField);
      document.removeEventListener("focusin", revealField);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCount() {
      try {
        const { count, error } = await supabase
          .from("gs_market_leads")
          .select("id", { count: "exact", head: true })
          .is("claimed_by", null);
        if (!cancelled && !error) setCount(count);
      } catch {
        // Keep the last successful count until the next refresh.
      }
    }
    loadCount();
    const timer = setInterval(() => {
      if (!document.hidden) loadCount();
    }, 30000);
    window.addEventListener("focus", refreshLeads);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", refreshLeads);
    };
  }, [user.id, pathname, revision]);

  return (
    <div className="installer min-h-dvh md:pl-64">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3"
      >
        Skip to content
      </a>
      <div className="fixed inset-y-0 left-0 hidden w-64 md:block">
        <Sidebar count={count} />
      </div>
      <Topbar count={count} />
      <main
        id="workspace"
        tabIndex={-1}
        className="scroll-mt-20 px-4 pt-6 pb-28 md:px-8 md:py-8"
      >
        <AccessBanner access={access} />
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<p role="status">Loading workspace…</p>}>
            {access.readOnly &&
            /^\/installer\/new-assessment\/?$/i.test(pathname) ? (
              <p>
                {access.pending
                  ? "Checking workspace…"
                  : "New assessments require active access."}
              </p>
            ) : (
              <Outlet
                context={{ refreshLeads, readOnly: access.readOnly, access }}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </main>
      <Navigation mobile count={count} />
    </div>
  );
}
