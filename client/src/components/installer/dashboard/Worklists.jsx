import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "../ui";
import { formatDate, formatNaira } from "../../../utils/formatters";

const tones = {
  quoted: "info",
  follow_up: "warning",
  converted: "success",
  lost: "danger",
};

function Heading({ title, to }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="ui-title">{title}</h2>
      <Link
        to={to}
        aria-label={`View all ${title.toLowerCase()}`}
        className="flex shrink-0 items-center gap-1 py-2 text-xs font-semibold text-teal-700 hover:underline"
      >
        View all <ArrowUpRight size={15} />
      </Link>
    </div>
  );
}

export function RecentCustomers({ customers }) {
  return (
    <Card className="min-w-0">
      <Heading title="Recent customers" to="/installer/customers" />
      {!customers.length ? (
        <EmptyState
          title="No customers yet"
          description="Create a customer while starting your first assessment."
          action={
            <Button as={Link} to="/installer/new-assessment">
              Start assessment
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-gray-100">
          {customers.map((customer) => {
            const latest = customer.assessments?.[0];
            const savings = latest?.results?.comparison?.savingsPerYear;
            return (
              <li key={customer.id}>
                <Link
                  to={`/installer/customers/${customer.id}`}
                  className="group flex items-center gap-3 py-4"
                >
                  <span
                    aria-hidden="true"
                    className="hidden size-10 shrink-0 place-items-center rounded-full bg-teal-50 font-semibold text-teal-800 sm:grid"
                  >
                    {customer.name?.trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold group-hover:text-teal-700">
                      {customer.name}
                    </p>
                    <p className="ui-caption mt-1 truncate">
                      {[
                        customer.state,
                        formatDate(customer.created_at, { year: false }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-4 max-sm:max-w-32">
                    <Badge tone={tones[customer.status]}>
                      <span className="capitalize">
                        {customer.status?.replaceAll("_", " ") ?? "new"}
                      </span>
                    </Badge>
                    <div className="text-right text-xs sm:w-28">
                      {!latest ? (
                        "No assessment"
                      ) : savings == null ? (
                        "No estimate"
                      ) : (
                        <>
                          <p className="font-semibold">
                            {formatNaira(savings, { compact: true })}
                          </p>
                          <p className="ui-caption">Est. yearly savings</p>
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function RecentLeads({ leads, pending, onClaim, feedback }) {
  return (
    <Card className="min-w-0">
      <Heading title="Available leads" to="/installer/leads" />
      {feedback && (
        <p role="status" className="mb-2 text-sm font-medium">
          {feedback}
        </p>
      )}
      {!leads.length && (
        <EmptyState
          title="No leads waiting"
          description="New quote requests from the calculator will appear here."
        />
      )}
      <ul className="divide-y divide-gray-100">
        {leads.map((lead) => {
          const savings = lead.calculator_result?.comparison?.savingsPerYear;
          return (
            <li
              key={lead.id}
              className="flex items-center justify-between gap-2 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{lead.name}</p>
                <p className="ui-caption mt-1">{lead.lga || lead.phone}</p>
                <p className="ui-caption truncate">
                  {[lead.state, formatDate(lead.created_at, { year: false })]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {savings > 0 && (
                  <p className="text-xs text-teal-700">
                    {formatNaira(savings, { compact: true })}/yr potential
                    savings
                  </p>
                )}
              </div>
              <Button
                variant="secondary"
                className="shrink-0 px-3 text-xs hover:text-teal-700"
                aria-label={`Claim lead for ${lead.name}`}
                disabled={pending != null}
                onClick={() => onClaim(lead)}
              >
                {pending === lead.id ? "Claiming…" : "Claim"}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
