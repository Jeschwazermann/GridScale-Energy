import { BriefcaseBusiness, FileText, Inbox, Users } from "lucide-react";
import { Card } from "../ui";

const number = new Intl.NumberFormat("en-NG");
const stages = [
  ["new", "New", "#71bfb0"],
  ["quoted", "Quoted", "#087f65"],
  ["follow_up", "Follow-up", "#f5b942"],
  ["converted", "Converted", "#133d35"],
  ["lost", "Lost", "#cd8179"],
  ["other", "Other", "#bbc5c3"],
];

export function Metrics({ data }) {
  const metrics = [
    ["Total customers", data.totalCustomers, Users, "bg-teal-50 text-teal-800"],
    [
      "Active pipeline",
      data.activePipeline,
      BriefcaseBusiness,
      "bg-emerald-100 text-emerald-900",
    ],
    [
      "Quotes sent",
      data.quotationsSent,
      FileText,
      "bg-indigo-50 text-indigo-800",
    ],
    [
      "Available leads",
      data.newLeadsCount,
      Inbox,
      "bg-amber-50 text-amber-900",
    ],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(([label, value, Icon, color]) => (
        <Card
          key={label}
          className="flex min-w-0 flex-col justify-between gap-3"
        >
          <dt className="flex flex-wrap-reverse items-center justify-between gap-2 text-sm font-medium text-gray-500">
            {label}
            <span
              className={`grid size-9 place-items-center rounded-xl ${color}`}
            >
              <Icon aria-hidden="true" size={18} />
            </span>
          </dt>
          <dd className="ui-metric wrap-anywhere">{number.format(value)}</dd>
        </Card>
      ))}
    </dl>
  );
}

export function ActivityChart({ months }) {
  const total = months.reduce((sum, month) => sum + month.count, 0);
  const maximum = Math.max(1, ...months.map((month) => month.count));
  return (
    <Card className="border-0 bg-(--forest) text-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="ui-title">Assessment activity</h2>
          <p className="mt-1 text-xs text-emerald-100/80">
            Last six months including this month
          </p>
        </div>
        <div className="text-right">
          <p className="ui-metric">{number.format(total)}</p>
          <p className="text-xs text-emerald-100/80">Total</p>
        </div>
      </div>
      <ol
        aria-label="Assessments by month"
        className="mt-6 flex h-44 gap-2 text-xs"
      >
        {months.map(({ label, count, start }, index) => (
          <li
            key={start}
            className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="sr-only">{label}</span>
            <span className="font-medium">{number.format(count)}</span>
            <div
              aria-hidden="true"
              className="w-3/5 max-w-14 rounded-t-md"
              style={{
                height: Math.max(2, (124 * count) / maximum),
                background: !count
                  ? "#ffffff40"
                  : index === months.length - 1
                    ? "var(--solar)"
                    : "var(--energy)",
              }}
            />
            <span
              aria-hidden="true"
              className="w-full border-t border-white/20 pt-2 text-center text-emerald-50"
            >
              {label}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function CustomerChart({ data }) {
  const { statuses, totalCustomers } = data;
  const segments = stages.filter(([key]) => key !== "other" || statuses.other);
  let cumulative = 0;
  const stops = segments.map(([key, , color]) => {
    const start = cumulative;
    cumulative += (100 * statuses[key]) / (totalCustomers || 1);
    return `${color} ${start}% ${cumulative}%`;
  });
  return (
    <Card className="flex flex-col">
      <h2 className="ui-title">Customer breakdown</h2>
      <p className="ui-caption mt-1">
        Active pipeline includes quoted and follow-up customers.
      </p>
      <div className="my-auto flex flex-wrap items-center justify-evenly gap-5 pt-5">
        <div
          aria-hidden="true"
          className="grid size-36 place-items-center rounded-full p-4"
          style={{
            background: totalCustomers
              ? `conic-gradient(${stops.join(",")})`
              : "var(--line)",
          }}
        >
          <div className="flex size-full flex-col items-center justify-center rounded-full bg-white">
            <strong className="text-xl font-semibold">
              {number.format(totalCustomers)}
            </strong>
            <span className="ui-caption">Customers</span>
          </div>
        </div>
        <dl className="min-w-32 flex-1 space-y-3">
          {segments.map(([key, label, color]) => (
            <div key={key} className="flex justify-between gap-2 text-xs">
              <dt className="flex items-center gap-2 text-gray-500">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: color }}
                />
                {label}
              </dt>
              <dd className="font-semibold">{number.format(statuses[key])}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
