import { Link } from "react-router-dom";
import { Loader, Pencil, Plus, X, Zap } from "lucide-react";
import { ProfileBuilder } from "../../profile/ProfileBuilder";
import { formatDate as fmtDate } from "../../../utils/formatters";
const PROFILE_TYPE_LABELS = {
  residential: "Residential",
  sme_office: "SME — Office",
  sme_retail: "SME — Retail",
  cold_room: "Cold Room",
  clinic: "Clinic",
  worship_centre: "Worship Centre",
};

const PROFILE_TYPE_ICONS = {
  residential: "🏠",
  sme_office: "🖥",
  sme_retail: "🏪",
  cold_room: "🧊",
  clinic: "🏥",
  worship_centre: "⛪",
};

/* ─── Tab definitions ────────────────────────────────────────── */
/* ─── ProfileCard ────────────────────────────────────────────── */
function ProfileCard({ profile, onEdit }) {
  const icon = PROFILE_TYPE_ICONS[profile.profile_type] ?? "⚡";
  const label =
    PROFILE_TYPE_LABELS[profile.profile_type] ?? profile.profile_type;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-lg shrink-0">
            {icon}
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800">{label}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {fmtDate(profile.created_at)}
            </p>
          </div>
        </div>
        <button
          disabled={!onEdit}
          onClick={() => onEdit(profile.id)}
          className="text-gray-300 hover:text-teal-600 transition-colors shrink-0"
          title="Edit profile"
        >
          <Pencil size={14} />
        </button>
      </div>

      <div className="mt-4 grid lg:grid-cols-3 gap-2">
        <div className="bg-gray-50 rounded-xl px-3 py-2.5">
          <p className="text-[11px] text-gray-500 mb-0.5">Daily load</p>
          <p className="text-sm font-bold text-gray-800 font-mono">
            {profile.total_daily_kwh_weekday ?? "—"}
            <span className="text-[11px] font-normal text-gray-500 ml-1">
              kWh
            </span>
          </p>
        </div>
        <div className="bg-gray-50 rounded-xl px-3 py-2.5">
          <p className="text-[11px] text-gray-500 mb-0.5">Peak demand</p>
          <p className="text-sm font-bold text-gray-800 font-mono">
            {profile.peak_demand_watts
              ? (profile.peak_demand_watts / 1000).toFixed(1)
              : "—"}
            <span className="text-[11px] font-normal text-gray-500 ml-1">
              kW
            </span>
          </p>
        </div>
        <div className="bg-gray-50 rounded-xl px-3 py-2.5">
          <p className="text-[11px] text-gray-500 mb-0.5">Grid hrs</p>
          <p className="text-sm font-bold text-gray-800 font-mono">
            {profile.grid_hours_weekday ?? "—"}
            <span className="text-[11px] font-normal text-gray-500 ml-1">
              h/day
            </span>
          </p>
        </div>
      </div>

      {profile.has_critical_loads && profile.critical_load_watts > 0 && (
        <div className="mt-3">
          <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">
            {(profile.critical_load_watts / 1000).toFixed(1)} kW critical load
          </span>
        </div>
      )}

      {profile.generator_fuel_spend_month && (
        <p className="mt-2.5 text-xs text-gray-500">
          Generator fuel:{" "}
          <span className="font-semibold text-gray-600">
            ₦{Number(profile.generator_fuel_spend_month).toLocaleString()}/month
          </span>
        </p>
      )}

      {profile.notes && (
        <p className="mt-2 text-xs text-gray-500 line-clamp-2">
          {profile.notes}
        </p>
      )}
    </div>
  );
}

export default function ProfileTab({
  readOnly,
  customer,
  assessments,
  profiles,
  profilesLoading,
  showBuilder,
  editProfileId,
  handleProfileSave,
  handleProfileCancel,
  handleOpenNewProfile,
  handleEditProfile,
}) {
  return (
    <>
      {showBuilder && !readOnly ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          {/* Header strip — shows context and an escape hatch */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-0.5">
                {editProfileId ? "Edit energy profile" : "New energy profile"}
              </p>
              <p className="text-sm font-semibold text-gray-700">
                {customer.name}
              </p>
            </div>
            <button
              onClick={handleProfileCancel}
              className="text-gray-300 hover:text-gray-500 transition-colors"
              title="Discard and go back"
            >
              <X size={18} />
            </button>
          </div>

          <ProfileBuilder
            customerId={customer.id}
            profileId={editProfileId}
            onSave={handleProfileSave}
            onCancel={handleProfileCancel}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Header row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-gray-700">
                Energy profiles
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                Capture how this customer uses energy. Profiles make sizing more
                accurate and comparisons credible.
              </p>
            </div>
            <button
              disabled={readOnly}
              onClick={handleOpenNewProfile}
              className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-all shrink-0"
            >
              <Plus size={13} /> Add profile
            </button>
          </div>

          {/* Loading */}
          {profilesLoading && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-10 flex items-center justify-center gap-3">
              <Loader size={18} className="text-amber-500 animate-spin" />
              <p className="text-sm text-gray-500">Loading profiles…</p>
            </div>
          )}

          {/* Empty state */}
          {!profilesLoading && profiles.length === 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-16 text-center">
              <Zap size={36} className="text-gray-200 mx-auto mb-3" />
              <p className="text-sm font-semibold text-gray-500 mb-1">
                No energy profile yet
              </p>
              <p className="text-xs text-gray-500 mb-5 max-w-sm mx-auto">
                An energy profile captures what appliances this customer runs,
                when they run them, and how much they spend on fuel. Use it to
                review daily demand and backup requirements.
              </p>
              <button
                disabled={readOnly}
                onClick={handleOpenNewProfile}
                className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-all"
              >
                <Plus size={14} /> Capture energy profile
              </button>
            </div>
          )}

          {/* Profile cards */}
          {!profilesLoading && profiles.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-2">
              {profiles.map((profile) => (
                <ProfileCard
                  key={profile.id}
                  profile={profile}
                  onEdit={readOnly ? null : handleEditProfile}
                />
              ))}
            </div>
          )}

          {/* Nudge toward assessment when profile exists but no assessment */}
          {!profilesLoading &&
            profiles.length > 0 &&
            !readOnly &&
            assessments.length === 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-5 py-4 flex items-start gap-3">
                <Zap size={15} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-amber-800">
                    Ready to size
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">
                    You have an energy profile. Run an assessment to turn it
                    into a system size and savings comparison.
                  </p>
                </div>
                <Link
                  to="/installer/new-assessment"
                  state={{
                    customerId: customer.id,
                    customerName: customer.name,
                  }}
                  className="text-xs font-semibold text-amber-700 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                >
                  Run assessment →
                </Link>
              </div>
            )}
        </div>
      )}
    </>
  );
}
