# GridScale Africa handover

Updated 29 December 2026 · Africa/Lagos

## Release status

**Next action — confirm both Render services are running [`e8aa782`](https://github.com/Jeschwazermann/GridScale-Energy/commit/e8aa782), then test the engineering suite end to end.** The commit was pushed to GitHub and the remote SHA was verified. The project owner confirmed applying the engineering migration before the push. The latest Render rollout, GitHub Actions result and production engineering workflow have not been verified.

| Area | Last confirmed state |
| --- | --- |
| Source | `Jeschwazermann/GridScale-Energy`, branch `main`. Local HEAD and the local tracking ref `origin/main` both point to `e8aa782`. |
| Hosting | React frontend and Express API are separate Render services. Public site is [gridscaleafrica.com](https://gridscaleafrica.com). Earlier releases were live. |
| Data | Supabase Auth, Postgres and Storage. Owner reported migrations through `202612250010_engineering.sql` applied. Do not reapply it to the existing database. |
| Earlier live checks | Owner confirmed receipt of a paid guest PDF and access to the admin dashboard. These checks predate the engineering release. |
| Engineering | Implemented and pushed. All outputs remain preliminary pending site and professional review. |
| Unpublished work | Guest energy report redesign and related tests remain local. See [working tree](#working-tree-and-database-history). |

## Product decisions and completed work

GridScale serves Nigerian households and businesses comparing power options, and installers who pay for calculation, design and quotation tools. The marketplace connects customers to screened local installers. Installation contracts and payments stay between those parties.

| Workflow | Implemented behaviour |
| --- | --- |
| Customer comparison | Free grid, generator and solar cost comparison. A detailed technical report costs ₦1,500 once through Paystack. Guests verify their email without an installer account. Orders link to a consumer record in `gs_consumers`. |
| Report delivery | Resend emails the generated PDF. Guests can recover purchases at `/reports`. Private link requests have a five-minute cooldown per email with visible feedback. Email links last 30 minutes and temporary PDF download URLs last five minutes. |
| Installer access | Card-free 14-day trial for an installer's own customers. Monthly Paystack plans are Solo at ₦3,000 and Team at ₦10,000 for up to three users. Renewal, failed-payment and cancellation handling are implemented. Expired workspaces retain read access. Team checkout is gated pending shared-seat support. |
| Installer tools | Customer records, appliance assessments, consumption profiles, sizing, cash flow, pricing, quotations and PDFs. Customers can accept or decline a shared quotation revision. Acceptance records the response without creating a job or charging for installation. |
| Single introduction | A consenting customer can be claimed first come, first served by an eligible, manually approved, paying local installer. Trials and complimentary access do not grant leads. An uncontacted claim expires after 24 hours. One replacement is allowed only with consent. Alerts support email and optional Telegram. WhatsApp is not implemented. |
| Paid quote comparison | Separate anonymous request with up to three eligible installer quotations. After two eligible quotes, the customer can pay ₦1,000 once to compare. Contact details are disclosed on selection. This does not require a report purchase. |
| Administration | Dedicated `/admin` workspace for payment and subscription metrics, customers, transactions, delivery issues, complaints, marketplace activity, access grants and equipment. Installer evidence and decisions require separate reviewer access. Verified live payments drive live revenue totals. |
| Engineering release | Customer-linked or standalone studies, equipment and price management, three alternatives, hourly simulation, saved revisions, four PDF outputs and explicit import into the quotation builder. The original six standalone calculators remain available. |

## Architecture and code map

| Responsibility | Start here |
| --- | --- |
| Frontend routing and authenticated API calls | [App.jsx](client/src/App.jsx), [installerApi.js](client/src/services/installerApi.js) |
| API registration, worker startup and database clients | [app.js](server/app.js), [server.js](server/server.js), [supabase.js](server/lib/supabase.js) |
| Public calculations and legacy sizing | [calculatorController.js](server/controllers/calculatorController.js), [sizingService.js](server/services/sizingService.js) |
| Checkout, webhook verification, entitlements and delivery | [billing.js](server/routes/billing.js), [payments.js](server/services/payments.js), [subscriptions.js](server/services/subscriptions.js), [fulfilment.js](server/services/fulfilment.js), [workspaceAccess.js](server/middleware/workspaceAccess.js) |
| Screening, alerts, comparisons and proposal responses | [verification.js](server/routes/verification.js), [leadRoute.js](server/routes/leadRoute.js), [leadAlerts.js](server/services/leadAlerts.js), [comparisons.js](server/routes/comparisons.js), [proposals.js](server/routes/proposals.js) |
| Admin and equipment screens | [AdminPage.jsx](client/src/pages/admin/AdminPage.jsx), [admin.js](server/routes/admin.js), [Equipment.jsx](client/src/pages/installer/Equipment.jsx) |
| Installer journey | [CustomerDetail.jsx](client/src/pages/installer/CustomerDetail.jsx) → [Engineering.jsx](client/src/pages/installer/Engineering.jsx) → [Studio.jsx](client/src/pages/installer/Studio.jsx) → [StudyResults.jsx](client/src/pages/installer/StudyResults.jsx) → [QuotationBuilderPage.jsx](client/src/pages/installer/QuotationBuilderPage.jsx) |
| Engineering services | [studio.js](server/routes/studio.js), [design.js](server/services/design.js), [equipment.js](server/services/equipment.js), [victronData.js](server/services/victronData.js), [irradiationService.js](server/services/irradiationService.js) |
| PDF paths | [designPdf.js](server/services/designPdf.js) for study documents, [report.js](server/services/report.js) for paid guest reports, [quotationPdf.js](server/services/quotationPdf.js) for formal quotations. The first two use pdfmake. Formal quotations require Puppeteer and Chrome. |

### Operational decisions

- The React/Vite client sends Supabase access tokens to Express. Keep the service-role key, Paystack and Resend secrets and role lists server-side. Service-role queries bypass row-level security, so retain explicit ownership checks on every study, history and PDF request.
- Platform administration and installer screening use independent backend allowlists, `PLATFORM_ADMIN_IDS` and `VERIFICATION_ADMIN_IDS`. Entries are confirmed Supabase Auth user UUIDs. They are distinct from API keys.
- Paystack amounts are stored in kobo and displayed in naira. Signed events arrive at `/api/billing/webhook`. Verify `charge.success`, `subscription.create`, `subscription.not_renew`, `subscription.disable` and `invoice.payment_failed` handling in an isolated test environment. Keep test subscriptions away from production data.
- The normal server entry point runs delivery, lead alerts, comparison notices and trial reminders according to feature flags. A sleeping backend delays these jobs. Report delivery uses `RESEND_API_KEY` and `REPORT_FROM` independently of Supabase Auth SMTP.
- Match client build flags to backend flags. Check billing, comparisons, lead alerts, trial reminders and Team settings in Render before relying on them. Current deployed values were not inspected. The engineering release introduced no extra payment or email credentials. See [README.md](README.md) for setup and staging procedures.

### Engineering decisions and limits

- `/api/engineering` retains the standalone calculators. `/api/studio` handles projects, catalogue events and exports. The API resolves submitted model IDs and recalculates studies. `gs_model_events` stores shared and owner-specific changes. `gs_designs` stores append-only snapshots grouped by project. A new calculation uses current prices and specifications. Existing revisions retain their original values. History shows the latest 100 revisions.
- The local catalogue has **209 entries**. **46** support preliminary sizing and **163** are reference-only. The local study selectors support search, brand filtering and private model creation. Deploy the API returning the created model key before the client. SRNE load VA is conservatively capped at rated watts. Check actual limits and BMS compatibility before installation. Additional BOQ parts are priced without electrical checks. Supplier observations older than 30 days are flagged. The seed contains one Nigerian supplier observation. Never treat it as a current quotation or automatically copy it into selling prices.
- Essential models critical loads. Balanced uses all scheduled loads. Extended doubles the requested storage window up to 24 hours. Identical rounded equipment quantities can be valid. The engine models 8,760 hours using repeated daily loads, one motor start at a time, solar production, battery charge and discharge, scheduled grid and generator hours, and unmet demand.
- An LGA lookup uses Nominatim and NASA POWER through the existing irradiation service. Check coordinates and source. Missing monthly data uses a flat worst-month estimate. Unlisted states default to 3.8 sun hours/day. Imported assessments can lack names and start times. Verify all schedules before quoting.
- The study covers one 230 V single-phase inverter up to 20 kVA and one equal-length string per active MPPT. Checks cover array voltage and current, battery limits, roof fit, voltage drop and an entered AC breaker and cable rating. Missing data remains a review item. Failed checks or missing selling prices block the proposal, BOQ export and linked quote import. Review warnings can remain on a draft.
- Financial outputs use pre-VAT selling prices and constant rates. Only displaced grid and generator purchases earn savings. Financing, replacements, degradation and detailed weather or shading effects are excluded. For assumptions and the site review checklist, see [ENGINEERING.md](ENGINEERING.md).

## Working tree and database history

**Keep Supabase SQL out of GitHub.** The exclusion is local in `.git/info/exclude`. Recreate it on a fresh clone and inspect staged files before committing. Do not force-add SQL or push the local archive branch.

- The checkout contains ignored `supabase/migrations/202612240009_subscriptions.sql`, `supabase/migrations/202612250010_engineering.sql` and `supabase/tests/subscriptions.sql`.
- Local branch `local/archive-with-sql-20261223` contains migrations 005–008 and the marketplace fixture. Migrations 001–004 referenced by the README were absent from both inspected migration directories. Locate the original baseline and those scripts in approved private storage before rebuilding an empty environment. A GitHub clone alone cannot reproduce the database.
- The earlier guest PDF redesign modifies `server/services/report.js` and `server/tests/unit/billing.test.js` and adds untracked `server/templates/energyReport.js` and `server/templates/gridscale.png`. Review these files together before a separate release. The deployed commit does not include that redesign.
- Preserve unrelated local changes in `.github/hooks/`, `previews/` and the root and server `.DS_Store` files. Avoid blanket staging, resets or cleanups.

## Testing status

These are the last recorded local release checks. No new test run or production check was performed for this document.

| Check | Result and scope |
| --- | --- |
| Server | 93 tests passed across 22 files in the working tree, including the local guest report test. The final PDF layout adjustment was followed by a passing rerun of all seven design tests. A clean checkout may have a different count. |
| Client | 68 tests passed across 20 files on the final full rerun. Lint and production build passed. An earlier admin test raced the API request and was changed to wait for it. |
| Database | Migration 010 ran against disposable PostgreSQL. The check confirmed a service-role insert, denied direct browser-role reads on the sampled tables and denied service-role updates to saved designs. Hosted Supabase was not exercised by that check. |
| Documents | All four PDF types generated in tests. A sample engineering report was rendered and inspected. Tests cover private cost exclusion and selling-field-only import. |
| Still open | GitHub CI for the pushed SHA, Render rollout, authenticated hosted workflow, real supplier verification and qualified engineering validation. |

Use Node.js 22 as in [CI](.github/workflows/ci.yaml). Install with `npm ci` in each directory on a fresh checkout. Use isolated test credentials as described in the README. From the project root run the following checks.

```sh
(cd server && npm test -- --pool=threads --maxWorkers=1 --testTimeout=30000)
(cd client && npm run lint && npm run build && npm test -- --pool=threads --maxWorkers=2 --testTimeout=30000)
```

Focused regression suites include [design.test.js](server/tests/unit/design.test.js), [studio.test.js](server/tests/integration/studio.test.js), [Studio.test.jsx](client/src/pages/installer/Studio.test.jsx) and [ResultsAndQuotes.test.jsx](client/src/pages/installer/ResultsAndQuotes.test.jsx).

## Agreed next steps

1. **Confirm deployment.** Check both Render deploy logs for `e8aa782` and check GitHub Actions. Confirm direct navigation to `/installer/engineering` and `/admin/equipment`. If a study fails, check the API response and migration state before changing the database.
2. **Run the installer journey with synthetic data.** Set private selling prices for a panel, inverter and battery. Open a customer assessment, select **Design solar system**, verify imported loads and location, compare all three options, then save and reopen a revision. Change a price and confirm the previous snapshot stays unchanged.
3. **Verify outputs and access.** Download the engineering report, site worksheet, customer proposal and BOQ. Check that customer documents contain no private costs. Import the BOQ into the linked quotation, confirm quantities and VAT, and avoid sending a test quote to a real customer. Check failed designs, missing prices, cross-workspace isolation, trial access and expired read-only access.
4. **Validate real installations.** Reconcile representative Nigerian home and SME cases with current manufacturer manuals, measured site conditions and a qualified engineer. Record model revisions, tolerances, observed differences and reviewer decisions. Verify BMS compatibility, actual surge duration, protection, earthing, fault levels, cable derating, roof structure and shading before relying on any design.
5. **Expand verified coverage.** Prioritise locally available equipment, dated Nigerian supplier prices and missing electrical limits. Promote reference entries only after checking the exact variant and source. Keep the draft designation until the engineering review is complete.

### Other outstanding work

Complete Team invitations and shared-workspace permissions before advertising three working seats. Verify recurring billing, cancellations, refunds and reconciliation in staging. Exercise the full paid comparison and notification journeys before enabling unverified flags. Review the separate guest PDF redesign and recover the missing migration baseline. These items have no confirmed release date.
