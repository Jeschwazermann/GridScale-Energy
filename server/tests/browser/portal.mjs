// Run against an isolated build. Every request is answered locally or blocked.
// From client: VITE_SUPABASE_URL=https://portal.test VITE_SUPABASE_ANON_KEY=test-anon-key VITE_API_URL=https://portal.test npm run build -- --outDir /tmp/gridscale-qa
// From server: node tests/browser/portal.mjs /tmp/gridscale-qa
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import puppeteer from "puppeteer";
import { calculateEnergy } from "../../services/energyService.js";
import { solarCost } from "../../services/solarService.js";
import { gridCost } from "../../services/gridService.js";
import { compareCosts } from "../../services/comparisonService.js";
import { sizeSystem } from "../../services/sizingService.js";
import { renderQuotationHtml } from "../../templates/quotationTemplate.js";

// Append --admin to exercise the standalone administration routes.
const root = process.argv[2];
assert(root, "Pass the isolated Vite output directory");
const origin = "https://portal.test";
const user = {
  id: "installer",
  email: "installer@example.test",
  user_metadata: {},
};
const installer = {
  id: user.id,
  company_name: "Solstice Energy",
  contact_name: "Ada Okoro",
  email: user.email,
  default_grid_tariff: 210,
};
const created_at = new Date().toISOString();
const results = {
  solar: { annualCost: 350000 },
  grid: { annualCost: 800000 },
  energy: { annualKWh: 3650, effectiveDailyKWh: 12.5 },
  comparison: { savingsPerYear: 450000, paybackYears: 6 },
};
const assessment = {
  id: "assessment",
  created_at,
  results,
  sizing_result: sizeSystem(12.5),
  appliances: [{ name: "Refrigerator", power: 200, hours: 10, units: 1 }],
  cashflow_result: {
    meta: {
      dieselEscalation: 0.1,
      gridEscalation: 0.1,
      dailyKwhDemand: 10,
      generatorHoursPerDay: 8,
      gridHoursPerDay: 12,
      dieselPriceUsed: 1200,
      gridTariffUsed: 210,
      capexNaira: 2700000,
    },
    yearly: Array.from({ length: 10 }, (_, i) => ({
      year: i + 1,
      cumulativeSolarCost: 2700000 + 50000 * (i + 1),
      cumulativeBaselineCost: 800000 * (i + 1),
      annualDieselCost: 500000,
      cumulativeSavings: 750000 * (i + 1) - 2700000,
    })),
    summary: {
      lifetimeSavingsNaira: 4800000,
      simplePaybackYears: 4,
      roiPercent: 177.8,
    },
  },
};
const customer = {
  id: "c",
  name: "Ife Adeyemi",
  phone: "08000000000",
  state: "Lagos",
  status: "quoted",
  created_at,
  assessments: [assessment],
  quotations: [],
};
const lead = {
  ...customer,
  id: "l",
  name: "Sam Bello",
  status: "new",
  calculator_result: results,
};
const tables = {
  customers: [customer],
  gs_market_leads: [lead],
  assessments: [assessment],
  quotations: [],
  consumption_profiles: [],
};
const failures = [];
let workspace = {
  plan: "trial",
  expires: new Date(Date.now() + 13 * 86400000).toISOString(),
  verification: "draft",
  seats: 1,
  checkoutEnabled: true,
};
const browser = await puppeteer.launch({ headless: "shell" });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
page.on("pageerror", (error) => failures.push(error.message));
await page.setRequestInterception(true);
page.on("request", async (request) => {
  const url = new URL(request.url());
  if (url.origin !== origin) return request.abort();
  const path = url.pathname;
  const json = (data, headers = {}) =>
    request.respond({
      contentType: "application/json",
      headers,
      body: JSON.stringify(data),
    });
  if (path.startsWith("/auth/v1/token"))
    return json({
      access_token: "fixture",
      refresh_token: "mock",
      expires_in: 3600,
      token_type: "bearer",
      user,
    });
  if (path === "/auth/v1/user") return json(user);
  if (path === "/rest/v1/installers") return json(installer);
  if (path.startsWith("/rest/v1/")) {
    const rows = tables[path.split("/").at(-1)];
    if (rows)
      return json(
        request.headers().accept?.includes("object") ? rows[0] : rows,
        { "content-range": `0-0/${rows.length}` },
      );
  }
  if (path === "/api/installer/workspace") return json(workspace);
  if (path === "/api/billing/renewal") return json({ status: "failed" });
  if (path === "/api/billing/history") return json([]);
  if (path === "/api/admin")
    return json({
      reviewer: true,
      gross: 300000,
      month: 300000,
      mrr: 0,
      subscriptions: 0,
      reports: 300000,
      comparisons: 0,
      complaints: 0,
      review: 0,
      failures: 0,
      deliveries: 0,
      unconfirmed: 1,
      plans: { trial: 4, solo: 0, team: 0, eligible: 0, suspended: 0 },
      leads: {
        total: 5,
        open: 2,
        claimed: 3,
        contacted: 2,
        converted: 1,
        expired: 0,
      },
      quotes: { total: 2, offers: 3, paid: 0, selected: 0, cancelled: 0 },
      alerts: 0,
    });
  if (path === "/api/admin/records") return json({ rows: [], more: false });
  if (path === "/api/calculate") {
    const { appliances, gridHours, gridTariff, capex, lifespan } = JSON.parse(
      request.postData(),
    );
    const energy = calculateEnergy(appliances, gridHours);
    const solar = solarCost(energy, capex, lifespan);
    const grid = gridCost(energy, gridTariff);
    return json({
      energy,
      grid,
      solar,
      comparison: compareCosts(grid, null, solar, capex, lifespan, energy),
    });
  }
  if (path.startsWith("/api/cashflow/scenarios"))
    return json({ scenarios: [] });
  if (path === "/api/installer/assessments") return json(assessment);
  if (path === "/api/installer/quotations") {
    const payload = JSON.parse(request.postData());
    return json({
      id: "quote",
      line_items: payload.lineItems,
      notes: payload.notes,
      payment_terms: payload.paymentTerms,
    });
  }
  if (path.startsWith("/api/")) {
    failures.push("Unexpected API " + path);
    return request.abort();
  }
  const file = request.isNavigationRequest() ? "index.html" : path;
  const contentType = {
    js: "text/javascript",
    css: "text/css",
    html: "text/html",
    jpg: "image/jpeg",
    png: "image/png",
    svg: "image/svg+xml",
  }[file.split(".").at(-1)];
  try {
    await request.respond({
      contentType,
      body: await readFile(join(root, file)),
    });
  } catch {
    await request.abort();
  }
});

const wait = (text) =>
  page.waitForFunction(
    (text) => document.body.innerText.includes(text),
    {},
    text,
  );
async function visit(path, text) {
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  await wait(text);
}
async function click(text) {
  const target = await page.waitForSelector(`::-p-text(${text})`, {
    visible: true,
  });
  await target.evaluate((element) =>
    element.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await target.click();
}
async function check(name, widths = [1440, 768, 375, 320]) {
  for (const width of widths) {
    await page.setViewport({ width, height: 900 });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const problems = await page.evaluate(() => {
      const issues = [];
      if (document.activeElement.matches("#workspace input")) {
        const field = document.activeElement.getBoundingClientRect();
        if (
          field.bottom >
          innerHeight - document.querySelector(".portal-tabs").offsetHeight
        ) {
          issues.push("Focused input is behind bottom navigation");
        }
      }
      if (document.documentElement.scrollWidth > innerWidth) {
        const overflow = [...document.querySelectorAll("main *")].find(
          (node) => node.getBoundingClientRect().right > innerWidth + 1,
        );
        issues.push(
          "horizontal overflow " +
            document.documentElement.scrollWidth +
            " " +
            overflow?.outerHTML.slice(0, 100),
        );
      }
      for (const node of document.querySelectorAll(
        "button,input,select,textarea",
      )) {
        if (!node.getClientRects().length || node.closest("[hidden]")) continue;
        if (
          !node.textContent?.trim() &&
          !node.labels?.length &&
          !node.getAttribute("aria-label") &&
          !node.getAttribute("aria-labelledby") &&
          !node.title
        )
          issues.push("unnamed " + node.outerHTML.slice(0, 100));
      }
      return issues;
    });
    for (const problem of problems)
      failures.push(`${name} ${width}: ${problem}`);
    if (width === 1440 || width === 375)
      await page.screenshot({
        path: join(root, "screens", name + width + ".png"),
      });
  }
  console.log("Checked", name);
}
async function checkAdmin() {
  await visit("/INSTALLER/ADMIN", "Welcome back");
  await page.type('[name="email"]', user.email);
  await page.type('[name="password"]', "fixture-only");
  await page.click('button[type="submit"]');
  await wait("Live gross payments");
  assert.equal(new URL(page.url()).pathname, "/admin");
  assert.equal(await page.$(".portal-tabs"), null);
  await check("admin");
  await page.click('[aria-label="Administration menu"]');
  await page.click('a[href="/admin/marketplace"]');
  await wait("Local introductions");
  await check("admin-marketplace");
  await visit("/admin/transactions?status=failed", "No matching records");
  assert.equal(await page.$eval("select", (el) => el.value), "failed");
  await check("admin-transactions");
}

async function checkSubscriptions() {
  await visit("/installer/customers", "Welcome back");
  await page.type('[name="email"]', user.email);
  await page.type('[name="password"]', "fixture-only");
  await page.click('button[type="submit"]');
  await wait("days remaining");
  await wait(customer.name);
  await wait("Add customer");
  await check("trial");
  workspace = { ...workspace, plan: "inactive", expires: null };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await wait("Read-only workspace");
  assert.equal(
    await page.$eval('select[aria-label^="Status for"]', (el) => el.disabled),
    true,
  );
  assert(
    !(await page.evaluate(() =>
      document.body.innerText.includes("Add customer"),
    )),
  );
  await check("expired");
  await visit(
    "/installer/new-assessment",
    "New assessments require active access",
  );
  await click("View plans");
  await wait("Your last renewal failed");
  await check("renew");
  workspace = {
    ...workspace,
    plan: "solo",
    expires: new Date(Date.now() + 30 * 86400000).toISOString(),
  };
  await visit("/installer/customers", "Add customer");
  await wait(customer.name);
  assert.equal(
    await page.$eval('select[aria-label^="Status for"]', (el) => el.disabled),
    false,
  );
  console.log("Verified paid workspace reactivation");
}

async function checkPortal() {
  await visit("/", "GridScale");
  await visit("/calculator", "Solar");
  await page.locator('input[placeholder="Watts"]').fill("500");
  await page.locator('input[placeholder="Hrs/day"]').fill("6");
  await page.click("button.h-6.w-11");
  await page.locator('input[name="gridTariff"]').fill("225");
  await click("12hrs");
  await page.locator('input[name="capex"]').fill("1200000");
  await page.locator('input[name="lifespan"]').fill("20");
  await click("Calculate My Energy Costs");
  await wait("Your Results");
  await click("Edit Inputs");
  await wait("Energy Cost Calculator");
  assert.equal(
    await page.$eval('input[placeholder="Watts"]', (input) => input.value),
    "500",
  );
  await visit("/installer/signup", "Create your account");
  await check("signup");
  await visit("/installer/dashboard", "Welcome back");
  await check("login");
  await page.type('[name="email"]', user.email);
  await page.type('[name="password"]', "fixture-only");
  await page.click('button[type="submit"]');
  await wait("Assessment activity");
  await check("dashboard");
  await page.click('[aria-label="Open navigation"]');
  await page.waitForSelector("dialog[open]");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog[open]", { hidden: true });
  await page.click(".portal-tabs a[href='/installer/customers']");
  await wait(customer.name);
  await check("customers");
  await click(customer.name);
  await wait("Energy cost comparison");
  await check("details");
  await click("Energy profile");
  await wait("No energy profile yet");
  await check("profile");
  await click("Assessment results");
  await click("View system sizing");
  await wait("Cumulative cost");
  await check("sizing");
  await click("Prepare quotation");
  await click("Open builder");
  await wait("Use sizing");
  await click("Use sizing");
  await check("quotation");
  await page.locator('input[type="number"][step="0.01"]').fill("150000");
  await click("Save quotation");
  await wait("Saved");
  await visit("/installer/leads", "Claim lead");
  await check("leads");
  await visit("/installer/settings", "Assessment defaults");
  await check("settings");
  await visit("/installer/new-assessment", customer.name);
  await page.click('input[type="radio"]');
  await click("Continue");
  await wait("Appliance usage");
  await check("appliances");
  await page.locator('input[list="catalogue"]').fill("Laptop");
  await page.locator('input[max="24"]').fill("8");
  await click("Continue");
  await wait("Energy sources and costs");
  await page.click('input[type="checkbox"]');
  await click("12h");
  await click("Use estimate");
  await page.waitForFunction(
    () => document.querySelectorAll('input[type="number"]')[1].value !== "",
  );
  const inputs = await page.$$('input[type="number"]');
  await inputs.at(-1).type("20");
  await check("sources");
  await click("Continue");
  await wait("Review assessment");
  await check("review");
  await click("Run assessment");
  await wait("Energy cost comparison");
  const html = renderQuotationHtml({
    installer,
    customer,
    createdAt: created_at,
    quoteRef: "GSA-TEST",
    totals: { subtotal: 100000, vat: 7500, grandTotal: 107500 },
    lineItems: [
      {
        description: "Inverter",
        quantity: 1,
        unitPrice: 100000,
        total: 100000,
      },
    ],
  });
  await page.setContent(html);
  const pdf = await page.pdf({ format: "A4", printBackground: true });
  assert(pdf.length > 1000);
  console.log("Rendered fixture PDF", pdf.length, "bytes");
}

try {
  await mkdir(join(root, "screens"), { recursive: true });
  if (process.argv.includes("--admin")) await checkAdmin();
  else if (process.argv.includes("--subscriptions")) await checkSubscriptions();
  else await checkPortal();
  assert.deepEqual(failures, []);
} catch (error) {
  console.error(
    failures,
    await page.evaluate(() => document.body.innerText.slice(0, 500)),
  );
  throw error;
} finally {
  await browser.close();
}
