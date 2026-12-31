import { useState, useEffect, useRef } from "react";
import { Link, useParams, useOutletContext } from "react-router-dom";
import { ArrowLeft, AlertCircle, Loader } from "lucide-react";
import { Tabs } from "../../components/installer/ui";
import CustomerHeader from "../../components/installer/customers/CustomerHeader";
import CustomerForm from "../../components/installer/customers/CustomerForm";
import AssessmentTab from "../../components/installer/customers/AssessmentTab";
import SizingTab from "../../components/installer/customers/SizingTab";
import ProfileTab from "../../components/installer/customers/ProfileTab";
import QuotationTab from "../../components/installer/customers/QuotationTab";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/useAuth";
import { fetchSizing } from "../../services/installerApi";
import { computeCashflow, computeScenarios } from "../../services/installerApi";

export default function CustomerDetail() {
  const readOnly = useOutletContext()?.readOnly;
  const { id } = useParams();
  const { user } = useAuth();

  const [customer, setCustomer] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeTab, setActiveTab] = useState("assessment");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showEditModal, setShowEditModal] = useState(false);

  const [sizing, setSizing] = useState(null);
  const [sizingLoading, setSizingLoading] = useState(false);
  const [sizingError, setSizingError] = useState(null);

  /* ── Profile state ── */
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [editProfileId, setEditProfileId] = useState(null);

  /* ── Fetch customer + assessments ── */
  useEffect(() => {
    if (!user?.id || !id) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(null);

      const { data, error: err } = await supabase
        .from("customers")
        .select("*, assessments(*), quotations(*)")
        .eq("id", id)
        .eq("installer_id", user.id)
        .single();

      if (cancelled) return;

      if (err || !data) {
        setError("Customer not found.");
        setLoading(false);
        return;
      }

      setCustomer(data);
      const sorted = (data.assessments ?? []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at),
      );
      setAssessments(sorted);
      setSelectedIdx(0);
      setSizing(null);
      setSizingError(null);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, id]);

  /* ── Fetch profiles — lazy, on first visit to the profile tab ──
     profilesFetchedRef guards against duplicate fetches.
     fetchProfiles() is also called imperatively after save/edit
     to refresh the list without re-mounting the whole page. */
  const profilesFetchedRef = useRef(false);

  const fetchProfiles = async () => {
    if (!id) return;
    setProfilesLoading(true);

    const { data, error: err } = await supabase
      .from("consumption_profiles")
      .select(
        `
        id,
        profile_type,
        total_daily_kwh_weekday,
        total_daily_kwh_weekend,
        peak_demand_watts,
        critical_load_watts,
        has_critical_loads,
        grid_hours_weekday,
        grid_hours_weekend,
        generator_fuel_spend_month,
        notes,
        created_at
      `,
      )
      .eq("customer_id", id)
      .order("created_at", { ascending: false });

    setProfilesLoading(false);

    if (!err) {
      setProfiles(data ?? []);
      profilesFetchedRef.current = true;
    }
  };

  useEffect(() => {
    if (activeTab === "profile" && !profilesFetchedRef.current) {
      fetchProfiles();
    }
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Selected assessment ── */
  const selectedAssessment = assessments[selectedIdx] ?? null;
  const assessmentResult =
    selectedAssessment?.result ?? selectedAssessment?.results ?? null;
  const lifespan = selectedAssessment?.settings?.lifespan ?? 25;
  const effectiveDailyKWh = assessmentResult?.energy?.effectiveDailyKWh ?? null;

  const [cashflowProjection, setCashflowProjection] = useState(null);
  const [cashflowScenarios, setCashflowScenarios] = useState(null);
  const [cashflowLoading, setCashflowLoading] = useState(false);
  const [cashflowError, setCashflowError] = useState(null);
  const cashflowFetchIdRef = useRef(0);
  /* ── Load sizing ── */
  const sizingFetchIdRef = useRef(0);
  const frozenSizing = selectedAssessment?.sizing_result ?? null;
  const displaySizing = frozenSizing ?? sizing;

  useEffect(() => {
    if (readOnly || activeTab !== "sizing") return;
    if (!effectiveDailyKWh) return;
    if (frozenSizing) return;

    let cancelled = false;
    const fetchId = ++sizingFetchIdRef.current;

    (async () => {
      setSizingLoading(true);
      setSizingError(null);

      try {
        const { data } = await fetchSizing(effectiveDailyKWh, {
          address: customer.address,
          lga: customer.lga,
          state: customer.state,
        });

        if (cancelled || fetchId !== sizingFetchIdRef.current) return;

        setSizing(data);
        setSizingLoading(false);

        const { error: persistErr } = await supabase
          .from("assessments")
          .update({ sizing_result: data })
          .eq("id", selectedAssessment.id);

        if (persistErr) {
          console.error("Failed to persist sizing_result:", persistErr.message);
        } else {
          setAssessments((prev) =>
            prev.map((a) =>
              a.id === selectedAssessment.id
                ? { ...a, sizing_result: data }
                : a,
            ),
          );
        }
      } catch (err) {
        if (cancelled || fetchId !== sizingFetchIdRef.current) return;
        setSizingError(
          err?.response?.data?.error || "Sizing calculation failed.",
        );
        setSizingLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    readOnly,
    activeTab,
    effectiveDailyKWh,
    frozenSizing,
    selectedAssessment?.id,
    customer?.address,
    customer?.lga,
    customer?.state,
  ]);

  /* ── Cashflow projection ──
     If a frozen result is already stored on the assessment, use it
     directly as a derived value — no effect needed for that path.
     The effect below only runs for the async fetch when no frozen
     result exists yet.                                             */
  const rawFrozen = selectedAssessment?.cashflow_result ?? null;
  const frozenCashflow =
    rawFrozen?.summary?.lifetimeSavingsNaira != null &&
    rawFrozen?.yearly?.length > 0 &&
    Math.abs(rawFrozen.summary.lifetimeSavingsNaira) < 1e15
      ? rawFrozen
      : null;

  const displayCashflow = frozenCashflow ?? cashflowProjection;

  /* ── Load cashflow projection (async fetch path only) ──
   Only triggers when the sizing tab is active, sizing is available,
   and no frozen result exists on the current assessment.           */
  useEffect(() => {
    if (readOnly || activeTab !== "sizing") return;
    if (!selectedAssessment?.id) return;
    if (!displaySizing) return; // wait until sizing exists
    if (!user?.id) return;

    // ── frozen path: projection already on the assessment row ──
    if (frozenCashflow) {
      let cancelled = false;
      computeScenarios(selectedAssessment.id, {})
        .then((res) => {
          if (!cancelled) setCashflowScenarios(res.data.scenarios);
        })
        .catch(() => {}); // scenarios are non-fatal
      return () => {
        cancelled = true;
      };
    }

    // ── live path: compute + persist ──
    let cancelled = false;
    const fetchId = ++cashflowFetchIdRef.current;

    (async () => {
      setCashflowLoading(true);
      setCashflowError(null);

      try {
        const [projRes, scenRes] = await Promise.allSettled([
          computeCashflow(selectedAssessment.id, { persist: true }),
          computeScenarios(selectedAssessment.id, {}),
        ]);

        if (cancelled || fetchId !== cashflowFetchIdRef.current) return;

        if (projRes.status === "rejected") {
          throw new Error(
            projRes.reason?.response?.data?.error ||
              projRes.reason?.message ||
              "Cashflow projection failed",
          );
        }

        const projection = projRes.value.data.projection;
        setCashflowProjection(projection);

        setAssessments((prev) =>
          prev.map((a) =>
            a.id === selectedAssessment.id
              ? { ...a, cashflow_result: projection }
              : a,
          ),
        );

        if (scenRes.status === "fulfilled") {
          setCashflowScenarios(scenRes.value.data.scenarios);
        }
      } catch (err) {
        if (!cancelled && fetchId === cashflowFetchIdRef.current) {
          setCashflowError(err.message);
        }
      } finally {
        if (!cancelled && fetchId === cashflowFetchIdRef.current) {
          setCashflowLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    readOnly,
    activeTab,
    selectedAssessment?.id,
    frozenCashflow,
    displaySizing,
    user?.id,
  ]);

  /* ── Profile builder handlers ── */
  const handleOpenNewProfile = () => {
    setEditProfileId(null);
    setShowBuilder(true);
  };

  const handleEditProfile = (profileId) => {
    setEditProfileId(profileId);
    setShowBuilder(true);
  };

  const handleProfileSave = async () => {
    setShowBuilder(false);
    setEditProfileId(null);
    // Reset the lazy-load guard so fetchProfiles runs fresh
    profilesFetchedRef.current = false;
    await fetchProfiles();
  };

  const handleProfileCancel = () => {
    setShowBuilder(false);
    setEditProfileId(null);
  };

  /* ── Render ── */
  if (loading) {
    return (
      <>
        <div className="flex items-center justify-center h-64">
          <Loader size={24} className="text-teal-600 animate-spin" />
        </div>
      </>
    );
  }

  if (error || !customer) {
    return (
      <>
        <div className="max-w-2xl mx-auto">
          <div className="bg-red-50 border border-red-100 rounded-xl px-5 py-4 flex items-center gap-3">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <p className="text-sm text-red-600">
              {error ?? "Customer not found."}
            </p>
          </div>
          <Link
            to="/installer/customers"
            className="inline-flex items-center gap-2 text-sm text-teal-600 hover:text-teal-700 font-medium mt-4"
          >
            <ArrowLeft size={15} /> Back to Customers
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* ── Back ── */}
        <Link
          to="/installer/customers"
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-teal-600 font-medium transition-colors"
        >
          <ArrowLeft size={15} /> Back to Customers
        </Link>

        <CustomerHeader
          readOnly={readOnly}
          customer={customer}
          onEdit={() => setShowEditModal(true)}
          onStatus={(status) => setCustomer((prev) => ({ ...prev, status }))}
          assessments={assessments}
          index={selectedIdx}
          sizing={displaySizing}
          onSelect={(index) => {
            setSelectedIdx(index);
            setSizing(null);
            setSizingLoading(false);
            setSizingError(null);
            setCashflowProjection(null);
            setCashflowScenarios(null);
            setCashflowLoading(false);
            setCashflowError(null);
          }}
        />
        {selectedAssessment && !readOnly && (
          <Link
            className="ui-button"
            data-variant="secondary"
            to="/installer/engineering"
            state={{
              customer: { name: customer.name, state: customer.state },
              assessment: {
                id: selectedAssessment.id,
                appliances: selectedAssessment.appliances,
                settings: selectedAssessment.settings,
              },
            }}
          >
            Design solar system
          </Link>
        )}
        <Tabs
          label="Customer workspace"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            {
              id: "assessment",
              label: "Assessment results",
              content: (
                <AssessmentTab
                  customer={customer}
                  onSize={() => setActiveTab("sizing")}
                  selectedAssessment={selectedAssessment}
                  assessmentResult={assessmentResult}
                  lifespan={lifespan}
                />
              ),
            },
            {
              id: "sizing",
              label: "System sizing",
              content: (
                <SizingTab
                  key={selectedAssessment?.id}
                  settings={selectedAssessment?.settings}
                  effectiveDailyKWh={effectiveDailyKWh}
                  sizingLoading={sizingLoading}
                  sizingError={sizingError}
                  displaySizing={displaySizing}
                  setActiveTab={setActiveTab}
                  cashflowLoading={cashflowLoading}
                  cashflowError={cashflowError}
                  displayCashflow={displayCashflow}
                  cashflowScenarios={cashflowScenarios}
                />
              ),
            },
            {
              id: "profile",
              label: "Energy profile",
              content: (
                <ProfileTab
                  readOnly={readOnly}
                  customer={customer}
                  assessments={assessments}
                  profiles={profiles}
                  profilesLoading={profilesLoading}
                  showBuilder={showBuilder}
                  editProfileId={editProfileId}
                  handleProfileSave={handleProfileSave}
                  handleProfileCancel={handleProfileCancel}
                  handleOpenNewProfile={handleOpenNewProfile}
                  handleEditProfile={handleEditProfile}
                />
              ),
            },
            {
              id: "quotation",
              label: "Quotation",
              content: (
                <QuotationTab
                  readOnly={readOnly}
                  customer={customer}
                  assessment={selectedAssessment}
                />
              ),
            },
          ]}
        />
      </div>
      {!readOnly && showEditModal && (
        <CustomerForm
          customer={customer}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) =>
            setCustomer((prev) => ({ ...prev, ...updated }))
          }
        />
      )}
    </>
  );
}
