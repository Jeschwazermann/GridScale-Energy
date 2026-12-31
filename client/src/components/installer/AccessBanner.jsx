import { Link } from "react-router-dom";

export default function AccessBanner({ access }) {
  if (
    access.pending ||
    (!access.readOnly && !["trial", "complimentary"].includes(access.plan))
  )
    return null;
  const label = access.plan === "trial" ? "Trial" : "Complimentary access";
  return (
    <div
      role="status"
      className={
        "mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 " +
        (access.readOnly || access.days <= 3
          ? "border-amber-200 bg-amber-50 text-amber-950"
          : "border-teal-200 bg-teal-50 text-teal-950")
      }
    >
      <span>
        {access.unavailable
          ? "Access check unavailable. Editing is paused until the next check."
          : access.readOnly
            ? access.checkoutEnabled === false
              ? "Read-only workspace. Your records are available. Contact GridScale to resume editing."
              : "Read-only workspace. Your records are available. Subscribe to resume editing."
            : label +
              " · " +
              access.days +
              (access.days === 1 ? " day" : " days") +
              " remaining"}
      </span>
      <Link className="font-semibold underline" to="/installer/settings">
        View plans
      </Link>
    </div>
  );
}
