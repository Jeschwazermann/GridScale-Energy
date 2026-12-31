import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const logo =
  "data:image/png;base64," +
  readFileSync(new URL("./gridscale.png", import.meta.url)).toString("base64");
const ink = "#102F39",
  teal = "#08766F",
  slate = "#466370",
  mist = "#EBF4F3",
  line = "#D2E1E2",
  amber = "#E8A644";
const fmt = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-NG", { maximumFractionDigits: 2 })
    : "—";
const money = (n) => (Number.isFinite(n) ? "NGN " + fmt(n) : "—");
const label = (text, color = teal) => ({
  text,
  color,
  bold: true,
  fontSize: 8,
  characterSpacing: 1,
});
const title = (text) => ({
  text,
  bold: true,
  fontSize: 27,
  margin: [0, 4, 0, 10],
});
const section = (text) => ({
  text,
  bold: true,
  fontSize: 14,
  margin: [0, 17, 0, 7],
});
const note = (text) => ({
  text,
  color: slate,
  fontSize: 9.5,
  margin: [0, 8, 0, 0],
});
const rule = (width = 507) => ({
  canvas: [
    {
      type: "line",
      x1: 0,
      y1: 0,
      x2: width,
      y2: 0,
      lineWidth: 0.7,
      lineColor: line,
    },
  ],
});
const pad = (n) => String(n).padStart(2, "0");

// Vector artwork stays sharp in print and has no network or browser dependencies.
function arrayDrawing() {
  const repeat = (n, fn) => Array.from({ length: n }, (_, k) => fn(k)).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="156" viewBox="0 0 230 156">
  <g stroke="#26606a" stroke-width="0.55">
  ${repeat(13, (k) => `<path d="M${8 + k * 18} 0v156"/>`)}
  ${repeat(9, (k) => `<path d="M0 ${6 + k * 18}h230"/>`)}
  </g>
  <circle cx="167" cy="40" r="23" fill="#F2BA55"/>
  <g stroke="#c2f1ec" fill="none" stroke-width="2.5">
  <path d="M55 69v60l34 -47v55 M135 80v57l35 -48v55 M55 129l34 8 M135 137l35 7"/>
  </g>
  <path d="M13 96l148 27 54 -66v6l-53 66 -149 -27Z" fill="#3e949a" stroke="#b6e8e6"/>
  <g transform="matrix(1 0.18 -0.8 1 66 30)">
  ${repeat(
    3,
    (
      k,
    ) => `<g transform="translate(${k * 50},0)"><rect width="48" height="66" fill="#145662" stroke="#e2ffff" stroke-width="1.6"/>
  <g stroke="#75bcc1" stroke-width=".65">${repeat(5, (j) => `<path d="M${8 + j * 8} 0v66"/>`)}${repeat(10, (j) => `<path d="M0 ${6 + j * 6}h48"/>`)}</g></g>`,
  )}
  </g></svg>`;
}

function grid(headers, widths, rows, left = 1) {
  const cells = (row, head) =>
    row.map((value, j) => ({
      ...(typeof value === "string" ? { text: value } : value),
      alignment: j < left ? "left" : "right",
      bold: head || j === row.length - 1,
      color: head ? "white" : ink,
      fontSize: head ? 8.5 : 10,
    }));
  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths,
      body: [cells(headers, true), ...rows.map((r) => cells(r, false))],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      fillColor: (j) => (j === 0 ? ink : j % 2 ? mist : "#F7FAFA"),
      paddingTop: () => 7,
      paddingBottom: () => 7,
      paddingLeft: () => 8,
      paddingRight: () => 8,
    },
  };
}

function callout(heading, body) {
  return {
    margin: [0, 16, 0, 0],
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: mist,
            margin: [12, 10],
            stack: [
              label(heading),
              { text: body, margin: [0, 5, 0, 0], fontSize: 10 },
            ],
          },
        ],
      ],
    },
    layout: "noBorders",
  };
}

function metrics(entries) {
  return {
    margin: [0, 18, 0, 16],
    columnGap: 15,
    columns: entries.map(([caption, value]) => ({
      stack: [
        label(caption, slate),
        {
          text: value,
          fontSize: value.length > 14 ? 13 : 18,
          bold: true,
          margin: [0, 5, 0, 0],
        },
      ],
    })),
  };
}

function compare(name, cost, max, color) {
  return {
    margin: [0, 9, 0, 5],
    stack: [
      {
        columns: [
          { text: name, color: slate },
          { text: money(cost), bold: true, alignment: "right" },
        ],
      },
      {
        margin: [0, 4, 0, 0],
        canvas: [
          { type: "rect", x: 0, y: 0, w: 507, h: 8, color: mist },
          { type: "rect", x: 0, y: 0, w: (507 * cost) / max, h: 8, color },
        ],
      },
    ],
  };
}

export function reportDocument(snapshot) {
  const { inputs: i, result: r, sizing: s, version, assessedAt } = snapshot;
  const { energy: e, comparison: c } = r;
  const b = s.estimatedCapex;
  const ref = createHash("sha256")
    .update(JSON.stringify(snapshot))
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  const date = assessedAt
    ? new Date(assessedAt).toLocaleDateString("en-GB", {
        timeZone: "Africa/Lagos",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
  const loads = i.appliances.map((a, j) => {
    const kwh = (a.power * a.hours * a.units) / 1000;
    return [
      a.name || "Load " + (j + 1),
      fmt(a.units),
      fmt(a.power),
      fmt(a.hours),
      fmt(kwh),
      fmt((100 * kwh) / e.dailyKWh) + "%",
    ];
  });
  const base = (r.grid?.annualCost ?? 0) + (r.generator?.annualCost ?? 0);
  const baseLabel =
    r.grid && r.generator
      ? "Grid and generator"
      : r.grid
        ? "Grid"
        : "Generator";
  const max = Math.max(base, r.solar.annualCost, 1);
  const saving = c.savingsPerYear;
  const returns = Number.isFinite(saving) ? saving * i.lifespan : null;
  const payback =
    c.paybackYears > 0 ? fmt(c.paybackYears) + " years" : "No payback";
  const supported = s.inverter.ratingKw >= e.peakLoadKw * 1.875;
  const budget = [
    ["PV modules", b.panelCost, teal],
    ["Battery storage", b.batteryCost, ink],
    ["Inverter allowance", b.inverterCost, "#498BA3"],
    ["Mounting, wiring and protection", b.bosCost, amber],
    ["Labour and commissioning", b.installationCost, "#89C6B5"],
  ];
  let offset = 0;
  const segments = budget.map(([, cost, color]) => {
    const w = (507 * cost) / b.total;
    const x = offset;
    offset += w;
    return { type: "rect", x, y: 0, w, h: 13, color };
  });
  return {
    pageSize: "A4",
    pageMargins: [44, 83, 44, 62],
    info: { title: "Energy assessment · " + ref, author: "GridScale Africa" },
    defaultStyle: {
      font: "Roboto",
      fontSize: 10.5,
      color: ink,
      lineHeight: 1.18,
    },
    header: () => ({
      margin: [44, 27, 44, 0],
      stack: [
        {
          columns: [
            { image: logo, width: 23 },
            {
              text: "GridScale Africa",
              bold: true,
              fontSize: 15,
              margin: [7, 3, 0, 0],
            },
            {
              width: 210,
              alignment: "right",
              stack: [
                label("ENERGY ASSESSMENT"),
                {
                  text: [date, "GS-" + ref].filter(Boolean).join("   /   "),
                  fontSize: 9,
                  color: slate,
                },
              ],
            },
          ],
        },
        { margin: [0, 11, 0, 0], ...rule() },
      ],
    }),
    footer: (page, count) => ({
      margin: [44, 6, 44, 0],
      stack: [
        rule(),
        {
          margin: [0, 9, 0, 0],
          columns: [
            {
              text: "gridscaleafrica.com",
              fontSize: 9,
              bold: true,
              color: teal,
            },
            {
              text: "Preliminary assessment   /   Model " + version,
              fontSize: 8.5,
              alignment: "center",
              width: 210,
              color: slate,
            },
            {
              ...label(pad(page) + "   /   " + pad(count), ink),
              alignment: "right",
            },
          ],
        },
      ],
    }),
    content: [
      {
        table: {
          widths: ["*"],
          body: [
            [
              {
                fillColor: ink,
                margin: [18, 9],
                columns: [
                  {
                    stack: [
                      {
                        ...label("01    /    SUMMARY", "#90E2CD"),
                        margin: [0, 14, 0, 12],
                      },
                      {
                        text: "Energy cost\nand solar sizing",
                        fontSize: 25,
                        lineHeight: 1.03,
                        bold: true,
                        color: "white",
                      },
                      {
                        text: "Based on your appliance list",
                        color: "#c3dedf",
                        margin: [0, 10, 0, 0],
                        fontSize: 10,
                      },
                    ],
                  },
                  { svg: arrayDrawing(), width: 211 },
                ],
              },
            ],
          ],
        },
        layout: "noBorders",
      },
      metrics([
        ["DAILY DEMAND", fmt(e.dailyKWh) + " kWh"],
        ["ANNUAL DEMAND", fmt(e.annualKWh) + " kWh"],
        ["CONNECTED LOAD", fmt(e.peakLoadKw) + " kW"],
      ]),
      rule(),
      section("Annual energy costs"),
      compare(baseLabel, base, max, slate),
      compare(
        "Solar including annualised equipment cost",
        r.solar.annualCost,
        max,
        teal,
      ),
      note(
        [
          r.grid &&
            "Grid electricity costs " + money(r.grid.annualCost) + " per year.",
          r.generator &&
            "Generator use costs " +
              money(r.generator.annualCost) +
              " per year.",
        ]
          .filter(Boolean)
          .join(" "),
      ),
      {
        margin: [0, 15, 0, 0],
        table: {
          widths: ["*"],
          body: [
            [
              {
                fillColor: mist,
                margin: [12, 10],
                stack: [
                  label(
                    saving > 0
                      ? "ESTIMATED ANNUAL SAVINGS"
                      : saving < 0
                        ? "ADDITIONAL ANNUAL COST"
                        : "ANNUAL DIFFERENCE",
                  ),
                  {
                    text: money(Math.abs(saving)),
                    bold: true,
                    fontSize: 21,
                    margin: [0, 4, 0, 4],
                  },
                  {
                    text:
                      saving === 0
                        ? "The two options have the same annual cost."
                        : base > 0
                          ? "Solar costs " +
                            fmt((Math.abs(saving) * 100) / base) +
                            "% " +
                            (saving < 0 ? "more" : "less") +
                            " per year than your current supply."
                          : "Your current supply has no recorded annual cost.",
                    fontSize: 10,
                  },
                ],
              },
            ],
          ],
        },
        layout: "noBorders",
      },
      section("Financial outlook"),
      grid(
        ["Solar budget", "Model horizon", "Simple payback", "Net savings"],
        ["*", 81, 88, 127],
        [[money(i.capex), fmt(i.lifespan) + " years", payback, money(returns)]],
      ),
      note(
        "Annual solar cost spreads your budget over " +
          i.lifespan +
          " years and includes maintenance. Payback uses the calculator’s annual savings estimate. This projection holds costs constant and excludes financing, inflation and future replacements.",
      ),
      { ...label("02    /    SYSTEM SPECIFICATION"), pageBreak: "before" },
      title("Solar equipment and budget"),
      grid(
        ["Component", "Preliminary specification"],
        [145, "*"],
        [
          [
            "Solar array",
            fmt(s.panels.count) +
              " × " +
              fmt(s.panels.unitWp) +
              " Wp (" +
              fmt(s.panels.totalKwp) +
              " kWp)",
          ],
          [
            "Battery storage",
            fmt(s.battery.units) +
              " × " +
              fmt(s.battery.kwhPerUnit) +
              " kWh LFP (" +
              fmt(s.battery.totalKwh) +
              " kWh)",
          ],
          [
            "Inverter",
            supported ? s.inverter.label : "Verify capacity on site",
          ],
        ],
        2,
      ),
      metrics([
        ["DESIGN DEMAND", fmt(e.effectiveDailyKWh) + " kWh/day"],
        ["PEAK SUN HOURS", fmt(s.irradiance.peakSunHours) + " h/day"],
        [
          "BACKUP ESTIMATE",
          fmt((s.battery.totalKwh * 0.64 * 24) / e.dailyKWh) + " hours",
        ],
      ]),
      rule(),
      note(
        "Backup assumes a steady " +
          fmt(e.dailyKWh / 24) +
          " kW average load, 80% usable battery capacity and 80% delivery efficiency. Actual runtime falls as demand rises.",
      ),
      section("Indicative installed cost"),
      { canvas: segments, margin: [0, 3, 0, 9] },
      grid(
        ["Cost component", "Share", "Estimate"],
        ["*", 63, 128],
        [
          ...budget.map(([name, cost, color]) => [
            { text: [{ text: "■   ", color }, name] },
            fmt((cost * 100) / b.total) + "%",
            money(cost),
          ]),
          ["Benchmark total", "100%", money(b.total)],
        ],
      ),
      callout(
        "BUDGET CHECK",
        (b.total === i.capex
          ? "The equipment estimate matches your input budget."
          : "The equipment estimate is " +
            money(Math.abs(b.total - i.capex)) +
            (b.total > i.capex ? " above" : " below") +
            " your input budget.") +
          " Page 1 uses your input budget. Recalculate with a supplier’s installed price before deciding.",
      ),
      note(
        (supported
          ? ""
          : "The inverter allowance is provisional. Confirm surge capacity before purchase. ") +
          "Ask a qualified installer to verify shading, roof space, electrical protection and ratings. This estimate is not a supplier quotation.",
      ),
      { ...label("03    /    INPUT SCHEDULE"), pageBreak: "before" },
      title("Appliance demand"),
      {
        text: "Daily energy equals quantity × watts × hours of use ÷ 1,000. Share shows each appliance’s contribution to daily demand.",
        margin: [0, 0, 0, 14],
        color: slate,
      },
      grid(
        ["Appliance", "Qty", "W / unit", "Hours / day", "kWh / day", "Share"],
        ["*", 23, 48, 55, 55, 43],
        loads,
      ),
      {
        unbreakable: true,
        stack: [
          {
            columns: [
              { text: "Total daily consumption", bold: true },
              {
                text: fmt(e.dailyKWh) + " kWh",
                bold: true,
                alignment: "right",
              },
            ],
            margin: [8, 10],
          },
          rule(),
          section("Supply assumptions"),
          grid(
            ["Input", "Operating assumption"],
            [145, "*"],
            [
              ...(r.grid
                ? [
                    [
                      "Grid availability",
                      fmt(i.gridHours) +
                        " h/day at " +
                        money(i.gridTariff) +
                        "/kWh",
                    ],
                  ]
                : []),
              ...(r.generator
                ? [
                    [
                      "Generator use",
                      fmt(i.genHours) +
                        " h/day at " +
                        money(i.fuelPrice) +
                        "/litre",
                    ],
                    ["Generator output", fmt(i.efficiency) + " kWh per litre"],
                  ]
                : []),
              ["Annual usage", "365 days at the daily schedule above"],
              ["Connected load", "All listed devices running together"],
            ],
            2,
          ),
          callout(
            "BEFORE REQUESTING A QUOTE",
            "Check the wattage on each appliance label and confirm typical daily operating hours. Tell your installer which appliances need backup during an outage.",
          ),
        ],
      },
    ],
  };
}
