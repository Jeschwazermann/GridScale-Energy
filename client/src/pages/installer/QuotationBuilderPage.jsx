import { billOfQuantities } from "../../components/installer/quotations/quantities";
import ProposalTools from "../../components/installer/quotations/ProposalTools";
import PriceBook from "../../components/installer/quotations/PriceBook";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useOutletContext,
} from "react-router-dom";
import { ArrowLeft, Download, Save, Sparkles } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
} from "../../components/installer/ui";
import Catalogue from "../../components/installer/quotations/Catalogue";
import LineItems from "../../components/installer/quotations/LineItems";
import { formatDate, formatNaira } from "../../utils/formatters";
import { useAuth } from "../../contexts/useAuth";
import { supabase } from "../../lib/supabase";
import {
  createQuotation,
  fetchQuotationPdf,
  loadCatalogue,
  updateQuotation,
  fetchSizing,
} from "../../services/installerApi";

const VAT_RATE = 0.075;

const emptyItem = (description = "") => ({
  id: Date.now() + Math.random(),
  description,
  quantity: 1,
  unitPrice: 0,
});

/* ─── Panel wattage parsing ──────────────────────────────────── */
const parsePanelWattage = (description = "") => {
  const match = description.match(/(\d+)\s*Wp/i);
  return match ? parseInt(match[1], 10) : null;
};

const QuotationBuilderPage = () => {
  const readOnly = useOutletContext()?.readOnly;
  const { id } = useParams();
  const study = useLocation().state?.study;
  const requestedId = useLocation().state?.assessmentId;
  const drafts = useRef(new Map());
  const navigate = useNavigate();
  const { user } = useAuth();

  const [customer, setCustomer] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [quotation, setQuotation] = useState(null);
  const [prefilled, setPrefilled] = useState(false);
  const [paymentTerms, setPaymentTerms] = useState("");
  const [actionError, setActionError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [lineItems, setLineItems] = useState([]);
  const [notes, setNotes] = useState("");
  const [validityDate, setValidityDate] = useState("");
  const [savingQuote, setSavingQuote] = useState(false);
  const [sizing, setSizing] = useState(null);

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

      const sorted = (data.assessments ?? []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at),
      );

      setCustomer(data);
      setAssessments(sorted);
      const index = Math.max(
        0,
        sorted.findIndex((row) => row.id === requestedId),
      );
      setSelectedIdx(index);

      const existingQuote = data.quotations?.find(
        (quote) => quote.assessment_id === sorted[index]?.id,
      );
      if (existingQuote) {
        setQuotation(existingQuote);
        setLineItems(
          existingQuote.line_items?.length ? existingQuote.line_items : [],
        );
        setPaymentTerms(existingQuote.payment_terms ?? "");
        setNotes(existingQuote.notes ?? "");
        setValidityDate(existingQuote.validity_date ?? "");
      } else {
        setQuotation(null);
        setLineItems([]);
        setPaymentTerms("");
        setNotes("");
        setValidityDate("");
      }

      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, id, requestedId]);

  const selectedAssessment = assessments[selectedIdx] ?? null;

  function switchAssessment(index) {
    drafts.current.set(selectedAssessment.id, {
      quotation,
      lineItems,
      validityDate,
      notes,
      prefilled,
      paymentTerms,
    });
    const nextId = assessments[index].id;
    const draft = drafts.current.get(nextId);
    const quote =
      draft?.quotation ??
      customer.quotations?.find((row) => row.assessment_id === nextId);
    setQuotation(quote ?? null);
    setLineItems(draft?.lineItems ?? quote?.line_items ?? []);
    setNotes(draft?.notes ?? quote?.notes ?? "");
    setValidityDate(draft?.validityDate ?? quote?.validity_date ?? "");
    setPrefilled(draft?.prefilled ?? false);
    setPaymentTerms(draft?.paymentTerms ?? quote?.payment_terms ?? "");
    setActionError("");
    setSizing(null);
    setSelectedIdx(index);
  }

  const frozenSizing = selectedAssessment?.sizing_result ?? null;
  const estimate = frozenSizing ?? sizing;
  const inverter = estimate?.inverter;
  const outsideRange =
    inverter?.exceedsRange ||
    (inverter?.sizeKva >= 20 &&
      inverter.continuousPeakKw * 1.875 > inverter.sizeKva);
  const displaySizing = outsideRange ? null : estimate;

  useEffect(() => {
    if (!selectedAssessment) return;
    if (readOnly || frozenSizing) return;

    const assessmentResult =
      selectedAssessment.result ?? selectedAssessment.results ?? null;
    const effectiveDailyKWh =
      assessmentResult?.energy?.effectiveDailyKWh ?? null;

    if (!effectiveDailyKWh) return;

    let cancelled = false;

    (async () => {
      try {
        const { data } = await fetchSizing(effectiveDailyKWh, {
          address: customer?.address,
          lga: customer?.lga,
          state: customer?.state,
        });

        if (cancelled) return;
        setSizing(data);

        const { error: persistErr } = await supabase
          .from("assessments")
          .update({ sizing_result: data })
          .eq("id", selectedAssessment.id);

        if (!persistErr) {
          setAssessments((prev) =>
            prev.map((a) =>
              a.id === selectedAssessment.id
                ? { ...a, sizing_result: data }
                : a,
            ),
          );
        }
      } catch {
        // Non-blocking — builder stays fully manual if sizing unavailable.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    selectedAssessment,
    readOnly,
    frozenSizing,
    customer?.address,
    customer?.lga,
    customer?.state,
  ]);

  const handleCatalogueAdd = (description, unitPrice = 0) => {
    setPrefilled(false);
    const wattage = parsePanelWattage(description);
    const hasExistingPanelItem = lineItems.some(
      (i) => parsePanelWattage(i.description) !== null,
    );
    if (wattage && !hasExistingPanelItem && displaySizing?.panels?.totalKwp) {
      const smartQty = Math.ceil(
        (displaySizing.panels.totalKwp * 1000) / wattage,
      );
      setLineItems((prev) => [
        ...prev,
        { ...emptyItem(description), unitPrice, quantity: smartQty },
      ]);
      return;
    }
    setLineItems((prev) => [...prev, { ...emptyItem(description), unitPrice }]);
  };

  const handleAddCustom = () => {
    setPrefilled(false);
    setLineItems((prev) => [...prev, emptyItem()]);
  };

  const removeLineItem = (itemId) => {
    setPrefilled(false);
    setLineItems((prev) => prev.filter((_, index) => index !== itemId));
  };

  const updateLineItem = (itemId, field, value) => {
    setPrefilled(false);
    setLineItems((prev) =>
      prev.map((i, index) => (index === itemId ? { ...i, [field]: value } : i)),
    );
  };

  const [pricing, setPricing] = useState(false);
  const [pricingHint, setPricingHint] = useState("");
  async function handlePrefillFromSizing() {
    if (!displaySizing || pricing) return;
    setActionError("");
    if (prefilled) {
      setLineItems([]);
      setPrefilled(false);
      return;
    }
    setPricing(true);
    let catalogue = [];
    try {
      catalogue = await loadCatalogue();
      setPricingHint(
        "Only unique matching catalogue descriptions are priced. Review each specification and site allowance.",
      );
    } catch {
      setPricingHint("Catalogue unavailable. Enter selling prices manually.");
    }
    try {
      setLineItems(
        billOfQuantities(displaySizing, catalogue).map((line) => ({
          ...emptyItem(),
          ...line,
        })),
      );
      setPrefilled(true);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setPricing(false);
    }
  }

  const subtotal = useMemo(
    () =>
      lineItems.reduce(
        (sum, i) =>
          sum + (parseFloat(i.quantity) || 0) * (parseFloat(i.unitPrice) || 0),
        0,
      ),
    [lineItems],
  );

  const vat = subtotal * VAT_RATE;
  const totalCost = subtotal + vat;

  const quoteRef = quotation?.id
    ? `GSA-${String(quotation.id).slice(0, 8).toUpperCase()}`
    : "DRAFT";

  const dirty =
    !quotation ||
    notes !== (quotation.notes ?? "") ||
    paymentTerms !== (quotation.payment_terms ?? "") ||
    validityDate !== (quotation.validity_date ?? "") ||
    JSON.stringify(lineItems) !== JSON.stringify(quotation.line_items ?? []);
  const invalid = lineItems.some(
    (item) =>
      !item.description?.trim() ||
      !Number.isSafeInteger(Number(item.quantity)) ||
      Number(item.quantity) < 1 ||
      item.unitPrice === "" ||
      !Number.isFinite(Number(item.unitPrice)) ||
      Number(item.unitPrice) < 0,
  );
  const busy = savingQuote || downloading || pricing;

  async function saveQuotation() {
    if (invalid || !selectedAssessment || !lineItems.length || busy) return;
    setActionError("");
    setSavingQuote(true);
    try {
      const payload = {
        assessmentId: selectedAssessment.id,
        lineItems: lineItems.map((item) => ({
          ...item,
          description: item.description.trim(),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
        })),
        notes,
        paymentTerms,
        validityDate: validityDate || null,
      };
      const { data } = quotation?.id
        ? await updateQuotation(quotation.id, payload)
        : await createQuotation(payload);
      setQuotation(data);
      setLineItems(data.line_items);
      setPrefilled(false);
    } catch {
      setActionError(
        "Couldn’t save the quotation. Your edits are still here. Please retry.",
      );
    } finally {
      setSavingQuote(false);
    }
  }

  async function download() {
    if (dirty || busy || !quotation?.id) return;
    setDownloading(true);
    setActionError("");
    try {
      const { data } = await fetchQuotationPdf(quotation.id);
      if (!data.size || !data.type.startsWith("application/pdf"))
        throw new Error("Invalid PDF");
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${quoteRef}.pdf`;
      link.click();
      setTimeout(URL.revokeObjectURL.bind(URL, url), 30000);
    } catch {
      setActionError("Couldn’t download the saved PDF. Try again.");
    } finally {
      setDownloading(false);
    }
  }

  if (loading)
    return (
      <div role="status">
        Loading quotation…
        <Skeleton className="mt-3 h-64" />
      </div>
    );
  if (error || !customer)
    return <ErrorState>{error || "Customer unavailable."}</ErrorState>;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <button
        onClick={() => navigate(`/installer/customers/${customer.id}`)}
        className="flex cursor-pointer items-center gap-2 font-medium text-teal-700"
      >
        <ArrowLeft size={16} />
        Back to customer
      </button>
      <PageHeader
        title="Quotation builder"
        description={[customer.name, customer.address]
          .filter(Boolean)
          .join(" · ")}
        action={
          selectedAssessment && (
            <select
              className="ui-input max-w-full sm:w-auto"
              aria-label="Quotation assessment"
              value={selectedIdx}
              disabled={busy}
              onChange={(e) => switchAssessment(Number(e.target.value))}
            >
              {assessments.map((row, index) => (
                <option key={row.id} value={index}>
                  Assessment {assessments.length - index} ·{" "}
                  {formatDate(row.created_at)}
                </option>
              ))}
            </select>
          )
        }
      />
      {readOnly && <PriceBook readOnly />}
      {!selectedAssessment ? (
        <Card>
          <EmptyState title="Run an assessment first" />
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <fieldset disabled={busy || readOnly} className="min-w-0 space-y-5">
            <Card>
              {outsideRange && (
                <p role="status">
                  Demand exceeds the standard inverter range. Automatic sizing
                  is unavailable.
                </p>
              )}
              {study && selectedAssessment.id === requestedId && (
                <div className="mb-4 rounded-xl bg-teal-50 p-4">
                  <p className="mb-2">
                    {study.name} draft · {study.lines.length} priced items ·
                    Engineering review required
                  </p>
                  <Button
                    onClick={() => {
                      if (
                        lineItems.length &&
                        !window.confirm(
                          "Replace the current quotation items with the saved design?",
                        )
                      )
                        return;
                      setLineItems(
                        study.lines.map(
                          ({ description, quantity, unitPrice }) => ({
                            ...emptyItem(description),
                            quantity,
                            unitPrice,
                          }),
                        ),
                      );
                      setPrefilled(false);
                    }}
                  >
                    Import design BOQ
                  </Button>
                </div>
              )}
              {displaySizing && (!lineItems.length || prefilled) && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-50 p-4">
                  <div>
                    <p className="font-semibold">Bill of quantities</p>
                    <p className="ui-caption mt-1">
                      {displaySizing.panels?.count} panels ·{" "}
                      {displaySizing.inverter?.sizeKva} kVA inverter ·{" "}
                      {displaySizing.battery?.totalKwh} kWh storage
                    </p>
                  </div>
                  <Button onClick={handlePrefillFromSizing}>
                    <Sparkles size={16} />
                    {prefilled
                      ? "Undo prefill"
                      : pricing
                        ? "Pricing…"
                        : "Use sizing"}
                  </Button>
                </div>
              )}
              {prefilled && <p className="ui-caption mb-3">{pricingHint}</p>}
              {!readOnly && <PriceBook onAdd={handleCatalogueAdd} />}
              <Catalogue
                onAdd={handleCatalogueAdd}
                onCustom={handleAddCustom}
              />
            </Card>
            <Card>
              <h2 className="ui-title">Line items ({lineItems.length})</h2>
              <LineItems
                items={lineItems}
                update={updateLineItem}
                remove={removeLineItem}
              />
            </Card>
            <Card className="space-y-4">
              <h2 className="ui-title">Terms and validity</h2>
              <Input
                type="date"
                label="Valid until"
                value={validityDate}
                onChange={(e) => setValidityDate(e.target.value)}
              />
              <Input
                label="Payment terms"
                placeholder="Deposit and balance schedule"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
              />
              <Input
                label="Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Card>
          </fieldset>
          <aside className="min-w-0 space-y-4 self-start xl:sticky xl:top-24">
            <Card className="space-y-5 border-0 bg-(--forest) text-white">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-emerald-100">
                <span>{quoteRef}</span>
                <span role="status">{dirty ? "Unsaved" : "Saved"}</span>
              </div>
              <div>
                <h2 className="text-sm text-emerald-100">Quotation total</h2>
                <p className="ui-metric mt-2 wrap-anywhere">
                  {formatNaira(totalCost)}
                </p>
              </div>
              <dl className="space-y-2 border-t border-white/20 pt-4">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd>{formatNaira(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>VAT (7.5%)</dt>
                  <dd>{formatNaira(vat)}</dd>
                </div>
              </dl>
            </Card>
            {invalid && (
              <p role="alert" className="text-sm text-red-800">
                Enter a description, whole quantity above zero and nonnegative
                unit price for every item.
              </p>
            )}
            {lineItems.some((item) => Number(item.unitPrice) === 0) && (
              <p className="text-sm text-amber-900">
                Some items have a zero price. Check them before saving.
              </p>
            )}
            {actionError && <ErrorState>{actionError}</ErrorState>}
            <Button
              className="w-full"
              onClick={saveQuotation}
              disabled={
                readOnly || busy || invalid || !lineItems.length || !dirty
              }
            >
              <Save size={16} />
              {savingQuote
                ? "Saving…"
                : quotation?.id
                  ? "Update quotation"
                  : "Save quotation"}
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              disabled={busy || dirty || !quotation?.id}
              onClick={download}
            >
              <Download size={16} />
              {downloading ? "Preparing PDF…" : "Download PDF"}
            </Button>
            <ProposalTools
              readOnly={readOnly}
              key={selectedAssessment.id}
              quote={quotation}
              items={lineItems}
              dirty={dirty}
              invalid={invalid}
              load={(lines, snapshot) => {
                if (
                  lineItems.length &&
                  !window.confirm("Replace the current draft with these items?")
                )
                  return;
                setLineItems(
                  lines.map((i) => ({
                    ...emptyItem(i.description),
                    quantity: i.quantity,
                    unitPrice: i.unitPrice,
                  })),
                );
                setPrefilled(false);
                if (snapshot) {
                  setNotes(snapshot.notes ?? "");
                  setPaymentTerms(snapshot.payment_terms ?? "");
                  setValidityDate(snapshot.validity_date ?? "");
                }
              }}
            />
            {dirty && (
              <p className="ui-caption">
                Save changes to download the latest PDF.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};

export default QuotationBuilderPage;
