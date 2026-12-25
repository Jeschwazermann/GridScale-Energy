import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";
import { check } from "./equipment.js";
import { parameters } from "./design.js";
const printer = new PdfPrinter({
  Roboto: {
    normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
    bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
  },
});
const measures = {
  modules: "PV modules",
  series: "Modules per string",
  strings: "Strings / active MPPTs",
  pv: "Array (kWp)",
  packs: "Battery units in parallel",
  usable: "Usable storage (DC kWh)",
  target: "Backup energy target (AC kWh)",
  chargeA: "Charge current ceiling (A)",
  dcA: "Peak battery current (A)",
  acA: "AC output current screen (A)",
  coldVoc: "Cold Voc (V)",
  hotVmp: "Hot Vmp (V)",
  coldVmp: "Cold Vmp (V)",
  portrait: "Roof capacity in portrait",
  landscape: "Roof capacity in landscape",
};
const titles = {
  report: "Engineering study",
  proposal: "Solar proposal",
  boq: "Bill of quantities",
  worksheet: "Site worksheet",
};
const fmt = (n) =>
  n == null
    ? "—"
    : typeof n === "number"
      ? n.toLocaleString("en-NG", { maximumFractionDigits: 2 })
      : String(n);
const section = (text) => ({
  text,
  bold: true,
  fontSize: 13,
  color: "#006953",
  margin: [0, 14, 0, 6],
});
function table(headers, rows) {
  return {
    layout: "lightHorizontalLines",
    table: {
      dontBreakRows: true,
      headerRows: 1,
      widths: headers.map((_, i) => (i ? "auto" : "*")),
      body: [
        headers.map((text) => ({
          text,
          bold: true,
          color: "#165447",
          fillColor: "#e1f6ed",
        })),
        ...rows.map((r) => r.map(fmt)),
      ],
    },
  };
}
export function definition(row, index, type) {
  const s = row.snapshot,
    o = s.options[index];
  check(Object.hasOwn(titles, type) && o, "Unknown document.");
  check(
    !["proposal", "boq"].includes(type) || (!o.blocked && o.total != null),
    "Resolve failed checks and missing selling prices first.",
  );
  const content = [
    {
      text: "GRIDSCALE   /   AFRICA                                      SOLAR ENGINEERING     •     DRAFT",
      color: "#68dfaa",
      background: "#10362e",
      bold: true,
    },
    { text: titles[type], fontSize: 26, bold: true, margin: [0, 10, 0, 4] },
    {
      text: [
        s.input.name,
        s.customer?.name,
        o.name,
        new Date(row.created_at).toISOString().slice(0, 10),
      ]
        .filter(Boolean)
        .join("   /   "),
      bold: true,
    },
    {
      text: "Revision " + row.id + "   •   Method v" + s.version,
      fontSize: 8,
      color: "#526965",
      margin: [0, 4, 0, 12],
    },
    {
      text: o.blocked
        ? "FAILED CHECKS   /   Concept requires redesign"
        : "PRELIMINARY   /   Requires qualified engineering review before purchase or installation",
      color: "#92400e",
      bold: true,
    },
    section("Design basis"),
    [s.input.lga, s.input.state, s.source].filter(Boolean).join("  ·  ") +
      "   /   230 V single phase",
    fmt(o.a.kWh) +
      " kWh per day   /   " +
      fmt(o.a.va / 1000) +
      " kVA running   /   " +
      fmt(o.hours) +
      " h storage target",
    fmt(o.metrics.pv) +
      " kWp array   /   " +
      fmt(o.metrics.usable) +
      " kWh usable DC storage",
  ];
  if (type === "proposal" || type === "boq") {
    content.push(
      section("Estimated supply and installation"),
      table(
        ["Item", "Qty", "Unit ₦", "Amount ₦"],
        o.lines.map((l) => [
          l.description,
          l.quantity,
          l.unitPrice,
          l.quantity * l.unitPrice,
        ]),
      ),
      section("Subtotal    ₦" + fmt(o.total)),
      "Excludes VAT and unlisted items. Confirm supplier prices, site works and terms in a formal quotation.",
    );
    if (type === "proposal") {
      const a = o.energy.annual;
      content.push(
        section("Estimated annual supply"),
        table(
          ["Energy source", "kWh"],
          [
            ["Direct solar", a.direct],
            ["Battery", a.stored],
            ["Grid", a.grid],
            ["Generator", a.generator],
            ["Unserved", a.unmet],
          ],
        ),
      );
      if (o.financial)
        content.push(
          "Estimated net annual savings ₦" +
            fmt(o.financial.net) +
            "   /   Simple payback (years) " +
            fmt(o.financial.payback),
        );
      content.push(
        "Based on repeated daily schedules and monthly sunlight estimates. No allowance for degradation, replacements, finance or tariff changes. Output and backup duration are not guaranteed.",
      );
    }
  } else {
    content.push(
      section("Load schedule"),
      table(
        [
          "Equipment",
          "Qty",
          "W",
          "PF",
          "From",
          "Hours",
          "Start ×",
          "Essential",
        ],
        s.input.loads.map((l) => [
          l.name,
          l.qty,
          l.watts,
          l.pf,
          l.start,
          l.hours,
          l.surge,
          l.essential ? "Yes" : "No",
        ]),
      ),
      section("Equipment and traceability"),
    );
    for (const m of s.models)
      content.push(
        {
          text: m.name + "  /  " + m.revision,
          bold: true,
          link: m.source,
          color: "#006953",
        },
        Object.entries(m.specs)
          .map(([k, v]) => k + " " + fmt(v))
          .join("   "),
      );
    content.push(
      section("Design inputs"),
      table(
        ["Assumption", "Value"],
        Object.entries(parameters).map(([k, [title]]) => [title, s.input.p[k]]),
      ),
      section("Array and storage"),
      table(
        ["Measure", "Value"],
        Object.entries({
          ...Object.fromEntries(
            Object.entries(o.metrics).map(([k, v]) => [measures[k] || k, v]),
          ),
          ...Object.fromEntries(
            Object.entries(o.drops).map(([k, v]) => [k + " drop (%)", v]),
          ),
        }),
      ),
    );
    if (type === "report" && o.energy)
      content.push(
        section("Monthly balance in kWh"),
        table(
          [
            "Month",
            "Sun h/day",
            "Load",
            "Direct",
            "Battery",
            "Grid",
            "Gen",
            "Unmet",
          ],
          o.energy.monthly.map((m, i) => [
            i + 1,
            s.sun[i],
            m.demand,
            m.direct,
            m.stored,
            m.grid,
            m.generator,
            m.unmet,
          ]),
        ),
      );
    if (type === "worksheet")
      content.push(
        section("Site verification"),
        ...[
          "Roof dimensions, tilt, shade and structure",
          "Actual string Voc, polarity and insulation",
          "Cable route, derating and protective devices",
          "Earthing, fault level and isolation",
          "Battery communications and limits",
          "Engineer, date and signature",
        ].map((text) => ({
          text: text + "    ____________________________________",
          margin: [0, 8],
        })),
      );
  }
  if (type === "report") {
    const a = o.energy?.annual;
    content.push(
      { ...section("Design review   /   " + o.name), pageBreak: "before" },
      { text: s.input.name + "   •   " + row.id, color: "#526965" },
      section("Conceptual energy paths"),
      table(
        ["Source", "Conversion", "Destination"],
        [
          [
            o.metrics.strings +
              " PV string(s) × " +
              o.metrics.series +
              " modules",
            "MPPT → inverter",
            "AC loads",
          ],
          [
            o.metrics.packs + " battery unit(s)",
            "DC bus ↔ inverter",
            "AC loads",
          ],
          ["Grid or generator", "Transfer arrangement", "Residual demand"],
        ],
      ),
    );
    if (a)
      content.push(
        section("Annual energy balance"),
        table(
          [
            "Load (kWh)",
            "Direct solar",
            "Battery",
            "Grid",
            "Generator",
            "Unserved",
          ],
          [[a.demand, a.direct, a.stored, a.grid, a.generator, a.unmet]],
        ),
        {
          text: "A repeated hourly schedule and synthetic daylight curve are used. The bank starts at minimum usable charge. Annual totals exclude ageing, weather variability and maintenance outages.",
          margin: [0, 6, 0, 0],
        },
      );
  }
  if (type !== "boq")
    content.push(
      section("Checks and outstanding review"),
      ...o.checks
        .filter((c) => type !== "proposal" || c.status !== "pass")
        .map((c) => ({
          text: c.status.toUpperCase() + "   " + c.message,
          margin: [0, 2, 0, 0],
          color: { pass: "#165447", review: "#854d0e", fail: "#991b1b" }[
            c.status
          ],
        })),
    );
  return {
    pageSize: "A4",
    pageMargins: [42, 42, 42, 50],
    defaultStyle: {
      font: "Roboto",
      fontSize: 10,
      color: "#15372f",
      lineHeight: 1.24,
    },
    content,
    footer: (i, n) => ({
      text:
        "GridScale Africa     /     DRAFT     •     Not for construction                                         " +
        i +
        " / " +
        n,
      margin: [42, 12],
      fontSize: 9,
    }),
  };
}
export async function documentPdf(row, index, type) {
  const doc = printer.createPdfKitDocument(definition(row, index, type));
  const chunks = [];
  doc.end();
  for await (const chunk of doc) chunks.push(chunk);
  return Buffer.concat(chunks);
}
