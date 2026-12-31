import ComplaintForm from "./ComplaintForm";
import { CustomerComparisons } from "./QuoteComparisons";
import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import axios from "axios";
import {
  billingHistory,
  subscribe,
  renewalStatus,
} from "../services/installerApi";

const comparisons = import.meta.env.VITE_COMPARISONS_ENABLED === "true";
const billing = axios.create({ baseURL: import.meta.env.VITE_API_URL });
const button =
  "rounded-xl bg-teal-800 px-4 py-3 font-semibold text-white disabled:opacity-50";
const field = "min-w-0 w-full rounded-xl border border-slate-300 bg-white p-3";
function failure(error) {
  return (
    error.response?.data?.error ||
    "Service unavailable. Please try again later."
  );
}

function storedCooldowns() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("reportCooldowns") || "{}");
    return Object.fromEntries(
      Object.entries(saved).filter(([, end]) => end > Date.now()),
    );
  } catch {
    return {};
  }
}

export function ReportRequest({ inputs }) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [deadlines, setDeadlines] = useState(storedCooldowns);
  const [now, setNow] = useState(Date.now);
  const address = email.trim().toLowerCase();
  const seconds = Math.max(
    0,
    Math.ceil(((deadlines[address] || 0) - now) / 1000),
  );
  const waiting = seconds > 0;
  const countdown =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  function cooldown(duration = 300) {
    const start = Date.now();
    const next = { ...deadlines, [address]: start + duration * 1000 };
    setNow(start);
    setDeadlines(next);
    try {
      sessionStorage.setItem("reportCooldowns", JSON.stringify(next));
    } catch {
      /* Server still enforces the limit when storage is disabled. */
    }
  }

  async function request(event) {
    event.preventDefault();
    if (busy || waiting) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setNotice("");
    try {
      const { data } = await billing.post("/api/billing/reports/request", {
        ...form,
        inputs,
      });
      cooldown(data?.retryAfter);
      setNotice(
        "Private link sent. Check your inbox or spam folder. The link expires in 30 minutes.",
      );
    } catch (err) {
      if (err.response?.status === 429) {
        cooldown(err.response.data?.retryAfter);
        setNotice(
          "A link was recently requested. Check your inbox or spam folder.",
        );
      } else setNotice(failure(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="my-6 rounded-2xl border border-teal-200 bg-teal-50 p-6">
      <h2 className="text-xl font-bold text-teal-950">
        {comparisons
          ? inputs
            ? "Energy report or installer quotes"
            : "Access your reports and quotes"
          : inputs
            ? "Detailed energy report · ₦1,500"
            : "Recover your reports"}
      </h2>
      <p className="my-3 text-sm">
        {inputs
          ? "Get a PDF with appliance loads, estimated solar and battery sizing, equipment costs and projected savings. Verify your email before the one-time payment. No account required."
          : "Use your purchase email to access past PDFs."}
      </p>
      {comparisons && inputs && (
        <p className="mb-4 text-sm">
          Choose a ₦1,500 PDF or request up to three local quotes for free.
          Unlock the comparison for ₦1,000 only after two quotes arrive.
        </p>
      )}
      <form onSubmit={request} className="grid gap-3">
        {inputs && (
          <input
            aria-label="Name"
            className={field}
            name="name"
            required
            maxLength={100}
            placeholder="Full name"
          />
        )}
        <input
          aria-label="Email"
          readOnly={busy}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setNow(Date.now());
            setNotice("");
          }}
          className={field}
          name="email"
          type="email"
          placeholder="Email address"
          required
          maxLength={254}
        />
        <button
          type="submit"
          disabled={busy || waiting}
          className={
            button +
            " transition-colors enabled:cursor-pointer enabled:hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-not-allowed"
          }
        >
          {busy
            ? "Sending…"
            : waiting
              ? "Resend in " + countdown
              : deadlines[address]
                ? "Resend my private link"
                : "Email my private link"}
        </button>
        {notice && <p role="status">{notice}</p>}
        {inputs && (
          <Link className="underline" to="/reports">
            Recover previous reports
          </Link>
        )}
      </form>
    </section>
  );
}

function Guest({ token }) {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    billing
      .post("/api/billing/reports", { token })
      .then((r) => {
        if (active) setData(r.data);
      })
      .catch((err) => {
        if (active) setNotice(failure(err));
      });
    return () => {
      active = false;
    };
  }, [token]);
  async function open(download) {
    setBusy(true);
    try {
      const res = await billing.post(
        "/api/billing/reports" + (download ? "" : "/checkout"),
        { token, download },
      );
      window.location.assign(download ? res.data.signedUrl : res.data.url);
    } catch (err) {
      setNotice(failure(err));
      setBusy(false);
    }
  }
  return (
    <>
      {notice && <p role="alert">{notice}</p>}
      {(!token || notice) && <ReportRequest />}
      {token && !data && !notice && <p>Checking your private link…</p>}
      {comparisons && data && (
        <CustomerComparisons
          token={token}
          canCreate={data.hasAssessment}
          api={billing}
        />
      )}
      {data?.available && (
        <section className="my-6 rounded-2xl bg-teal-50 p-6">
          <h2 className="text-xl font-bold">Your technical report</h2>
          <p className="my-4">
            Daily demand of {data.daily.toFixed(2)} kWh. One payment includes
            PDF delivery by email.
          </p>
          <button className={button} disabled={busy} onClick={() => open()}>
            Pay ₦1,500 with Paystack
          </button>
        </section>
      )}
      {data && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Purchased reports</h2>
          {!data.reports.length && <p>No purchases yet.</p>}
          {data.reports.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              {new Date(row.date).toLocaleString("en-GB")}
              <button
                disabled={busy || !row.ready}
                className={button}
                onClick={() => open(row.id)}
              >
                {row.ready ? "Download PDF" : "Preparing PDF…"}
              </button>
            </div>
          ))}
        </section>
      )}
      {data?.support && <ComplaintForm api={billing} token={token} />}
    </>
  );
}

function Result() {
  const [message, setMessage] = useState("Checking your payment…");
  useEffect(() => {
    const reference = new URLSearchParams(location.search).get("reference");
    billing
      .post("/api/billing/verify", { reference })
      .then(({ data }) =>
        setMessage(
          data.product === "comparison"
            ? "Payment confirmed. Return to your private link or request a new one below to compare quotes."
            : data.product === "report"
              ? "Payment confirmed. Your report will arrive by email. You can also use your original private link to download it once ready."
              : "Payment confirmed. Your monthly subscription is active.",
        ),
      )
      .catch(() =>
        setMessage(
          "Payment has not been confirmed yet. If charged, refresh this page before making another payment.",
        ),
      );
  }, []);
  return (
    <div className="space-y-5">
      <p role="status">{message}</p>
      <Link className="mr-4 underline" to="/reports">
        {comparisons ? "Access reports and quotes" : "Recover reports"}
      </Link>
      <Link className="underline" to="/installer/settings">
        Installer settings
      </Link>
    </div>
  );
}

export default function BillingPage() {
  const { pathname, hash } = useLocation();
  return (
    <main
      className={
        "mx-auto space-y-6 p-6 py-16 " +
        (comparisons && hash ? "max-w-5xl" : "max-w-xl")
      }
    >
      <Link to="/" className="font-semibold text-teal-800">
        GridScale Africa
      </Link>
      <h1 className="text-3xl font-bold">
        {pathname === "/reports" ? "Energy reports" : "Payment status"}
      </h1>
      {pathname === "/reports" ? (
        <Guest key={hash} token={hash.slice(1)} />
      ) : (
        <Result />
      )}
    </main>
  );
}

export function Plans({ active, checkoutEnabled, test }) {
  const [history, setHistory] = useState([]);
  const [renewal, setRenewal] = useState(null);
  useEffect(() => {
    let current = true;
    renewalStatus()
      .then(({ data }) => {
        if (current) setRenewal(data.status);
      })
      .catch(() => {
        if (current) setRenewal("unknown");
      });
    return () => {
      current = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    billingHistory()
      .then((r) => setHistory(r.data))
      .catch(() => setNotice("Billing history unavailable."));
  }, []);
  async function start(plan) {
    setBusy(true);
    try {
      window.location.assign((await subscribe(plan)).data.url);
    } catch (err) {
      setNotice(failure(err));
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-xl bg-white p-5">
      <h2 className="ui-title">Monthly billing</h2>
      <p>
        Your 14-day trial requires no card. Paid plans start immediately and
        renew automatically each month. Manage renewals through your Paystack
        subscription emails.
      </p>
      {renewal && (
        <p role="status" className="rounded-xl bg-amber-50 p-3">
          {
            {
              non_renewing:
                "Automatic renewal is off. Access continues through the paid period.",
              cancelled:
                "Paystack marked this subscription cancelled. Any remaining paid time is still available.",
              failed:
                "Your last renewal failed. Check your payment method in Paystack. Access ends at the paid-through date.",
              unknown:
                "Renewal status is unavailable. Check your Paystack subscription email.",
            }[renewal]
          }
        </p>
      )}
      {test && (
        <p role="status">Test checkout only. Use Paystack test credentials.</p>
      )}
      {!active && !checkoutEnabled && (
        <p>
          Subscription checkout is currently unavailable. Contact GridScale for
          access.
        </p>
      )}
      {!active && checkoutEnabled && (
        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy}
            className={button}
            onClick={() => start("solo")}
          >
            Solo · ₦3,000/month
          </button>
          {import.meta.env.VITE_TEAM_BILLING === "true" && (
            <button
              disabled={busy}
              className={button}
              onClick={() => start("team")}
            >
              Team · ₦10,000/month
            </button>
          )}
        </div>
      )}
      {notice && <p role="alert">{notice}</p>}
      {history.map((h) => (
        <p className="break-all text-sm" key={h.reference}>
          {new Date(h.paid_at).toLocaleDateString("en-GB")} · {h.product} · ₦
          {(h.amount / 100).toLocaleString("en-NG")} · {h.reference}
        </p>
      ))}
    </section>
  );
}
