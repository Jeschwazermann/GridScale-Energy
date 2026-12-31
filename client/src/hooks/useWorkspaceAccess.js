import { useEffect, useState } from "react";
import { fetchWorkspace } from "../services/installerApi";

export function useWorkspaceAccess(id) {
  const [state, setState] = useState(null);
  useEffect(() => {
    let active = true,
      version = 0,
      lastCheck;
    async function load() {
      const request = ++version;
      try {
        const { data } = await fetchWorkspace();
        if (!active || request !== version) return;
        lastCheck = {
          id,
          ...data,
          now: data.serverTime ?? Date.now(),
          received: Date.now(),
        };
        setState(lastCheck);
      } catch {
        if (!active || request !== version) return;
        // Keep an open draft through a brief network interruption. Writes still require server approval.
        const elapsed =
          lastCheck && Math.max(0, Date.now() - lastCheck.received);
        if (
          lastCheck &&
          elapsed < 180000 &&
          Date.parse(lastCheck.expires) > lastCheck.now + elapsed
        )
          setState({ ...lastCheck, now: lastCheck.now + elapsed });
        else setState({ id, unavailable: true });
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [id]);
  if (state?.id !== id) return { pending: true, readOnly: true };
  const days = Math.ceil((Date.parse(state.expires) - state.now) / 86400000);
  return {
    ...state,
    days,
    readOnly: !!state.unavailable || state.plan === "inactive" || days <= 0,
  };
}
