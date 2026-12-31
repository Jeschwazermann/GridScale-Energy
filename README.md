# GridScale Africa

GridScale Africa estimates the cost of powering a set of appliances with grid electricity, a generator, or solar. Its React client calls an Express API. The [calculation controller](server/controllers/calculatorController.js) coordinates [services](server/services/) for energy demand, source costs, and comparison.

## Run the calculator locally

Use Node.js 22, the version used in CI. From the repository root, run the following commands in one terminal. The placeholder credentials initialize the Supabase clients for this local calculation. Features that authenticate users or store records, including saved consumption profiles and leads, require a configured Supabase project. Keep the service key on the server.

```sh
cd server
npm ci
export SUPABASE_URL=https://example.supabase.co
export SUPABASE_SERVICE_KEY=test-service-key
export SUPABASE_ANON_KEY=test-anon-key
export PORT=3001
npm test
npm start
```

## Compare the cost of running two fans

In a second terminal, send the inputs from the [API integration test](server/tests/integration/calculate.test.js). Each 60 W fan runs eight hours per day throughout the year. The scenario assumes 12 hours of grid availability and 12 hours of generator availability per day. The solar inputs specify a ₦2 million installation with a 25-year lifespan.

```sh
curl -sS http://localhost:3001/api/calculate \
  -H 'Content-Type: application/json' \
  -d '{
    "appliances": [{"name":"Fan","power":60,"hours":8,"days":365,"units":2}],
    "gridTariff":100, "gridHours":12,
    "fuelPrice":1000, "efficiency":2, "genHours":12,
    "capex":2000000, "lifespan":25
  }'
```

| Response field         | Expected value | Calculation                                                  |
| ---------------------- | -------------: | ------------------------------------------------------------ |
| `energy.annualKWh`     |      350.4 kWh | 2 × 60 W × 8 h × 365 ÷ 1,000                                 |
| `grid.annualCost`      |        ₦17,520 | 175.2 kWh × ₦100/kWh                                         |
| `generator.annualCost` |        ₦96,360 | 175.2 kWh ÷ 2 kWh/litre × ₦1,000/litre, plus 10% maintenance |

The model allocates half the annual demand to each source in this scenario. The 12-hour inputs describe source availability. Appliance operating time comes from the separate eight-hour input. The response also includes the solar breakdown and comparison.

## Verification

The [server tests](server/tests/) cover energy, costs, cash flow, and the calculation endpoint. The integration suite checks the worked example and verifies HTTP 400 responses for an empty appliance list, source hours totaling more than 24, and zero solar capital cost. The [CI workflow](.github/workflows/ci.yaml) also installs, lints, builds, and tests the client.

## Engineering tools and workspace preview

The authenticated installer route `/installer/engineering` supports preliminary PV, battery, inverter, hybrid operating cost, project margin and investment estimates. Example values are editable. Use the same tool to load a saved scenario and compare results. The history lists the 50 latest snapshots across tools for the current owner.

Apply `supabase/migrations/202612190001_workspaces.sql` to a staging Supabase database before enabling persistence. It assumes public.installers.id matches auth.users.id. Existing confirmed installers receive a trial starting at migration time. Future trials start at confirmation. This migration records eligibility only. It leaves existing installer records in place and does not enable shared customer access.

- Build the client with `VITE_WORKSPACE_STATUS=true` to preview the owner's plan in Settings.

## Installer price catalogue

Apply `supabase/migrations/202612190002_catalogue.sql` after the workspace migration. In the quotation builder, open **My equipment catalogue** to manage the current owner's private price list. The original generic equipment picker remains available separately.

CSV imports accept up to 500 rows per file (500 KB). Use the downloadable template with headings `sku,description,cost,price`. Enter naira without thousands separators, with at most two decimal places. SKUs are case insensitive. Confirming the import replaces matching rows and leaves other products unchanged. A duplicate SKU or invalid price rejects the whole batch.

Adding a product copies the description and selling price to a new line item. Include the panel rating in the description, such as 550Wp, for automatic panel quantity suggestions when sizing data is available. Supplier costs remain in the catalogue. The displayed margin is per product before taxes and overheads.

## Packages and customer proposals

Apply `supabase/migrations/202612190003_proposals.sql` after the workspace and catalogue migrations. Check the staging schema uses UUID quotation IDs. Existing quotes become revision 1. Each subsequent save of items or terms creates a new revision. Ensure the frontend host serves the SPA for direct requests to `/proposal`.

In the quotation builder, **Use sizing** generates a preliminary bill of quantities for a complete assessment. Only unique catalogue descriptions matching after whitespace and case normalization supply prices. Check all quantities, equipment compatibility, site allowances and unpriced rows before quoting.

Use **Packages, sharing & history** to save reusable line items, restore a draft, or issue a private link to a saved quotation with up to two additional packages. All options share the same terms and VAT treatment. The PDF remains the base quotation. Check that the notes are customer-facing before sharing.

The link grants anyone holding it access to view and respond once, without identity verification. Treat it as confidential. It expires at the earlier of 30 days or the end of the validity date in Lagos. Reissuing, revoking, or editing the quotation invalidates the previous link. Reopen the panel to refresh responses. Responses are recorded against the revision, without collecting payment, changing the original quote or creating a job. Deleting a quotation also removes its revision history.

## Billing and guest report staging

Billing is disabled by default. Apply `supabase/migrations/202612190004_billing.sql` after the earlier migrations on a staging Supabase project with Storage enabled. Check that no existing broad Storage policies allow browser access to the private energy-reports bucket. Use synthetic customer data.

- Set server `BILLING_ENABLED=true`, `CLIENT_URL` to the frontend origin without a trailing slash, `PAYSTACK_SECRET_KEY` to a test secret, and `PAYSTACK_SOLO_PLAN` to the ₦3,000 monthly NGN plan code. Register the API URL ending in `/api/billing/webhook` for charge.success events. Set `PAYSTACK_WEBHOOK_SECRET` for Paystack-Signature. When omitted, the legacy x-paystack-signature header is checked against the API secret.
- Configure `RESEND_API_KEY` and `REPORT_FROM` for an approved sender. Paid energy reports use pdfmake with embedded fonts. Installer quotation PDFs still require Puppeteer and Chrome. Run the regular server entry point to start the report worker. It checks every 15 seconds and retries failed jobs after five minutes. Inspect paid gs_orders without delivered_at for delayed deliveries.
- Build with `VITE_BILLING_ENABLED=true`. Serve the SPA on direct requests to /reports and /payment-result. Never expose server secrets in Vite. The additional flags `VITE_TEAM_BILLING=true`, `TEAM_BILLING=true` and `PAYSTACK_TEAM_PLAN` enable ₦10,000 team checkout for testing. Keep this hidden until shared workspace access is ready.
- Test a free calculation, then request a ₦1,500 report. Email links expire after 30 minutes. Verify the purchase in Paystack test mode, check the emailed PDF and request another link from /reports. Recovery uses the same email without creating an installer account. The signed PDF URL lasts five minutes.
- On a dedicated staging database only, set ALLOW_TEST_SUBSCRIPTIONS=true and test an installer subscription in Settings. Confirm the initial charge, callback replay, renewal and billing history. Check the provider's transaction verification response includes the selected plan code and customer code. Access dates currently advance one calendar month from each successful charge. Confirm renewal dates with Paystack, particularly for month-end dates.

Keep ALLOW_LIVE_PAYMENTS unset. Before a live rollout, verify access enforcement against staging, complete team invitations, plan changes, refunds and reconciliation. Configure email abuse limits, retention for unused report requests and monitoring for delivery retries. The checkout guard prevents simultaneous plan initialization within 30 minutes. Verify expired provider sessions cannot still be paid before accepting real payments.

## Installer screening and single-customer introductions

Deploy the API, frontend and migration together in a maintenance window. The old portal queried raw leads and cannot load leads after the migration. The new portal expects the restricted view. Do not roll back to the old client to restore access.

1. On a staging copy with the original GridScale schema and all four December 19 migrations, run `supabase/migrations/202612220005_marketplace.sql` followed by `supabase/migrations/202612220006_lead_alerts.sql`. The first migration revokes direct lead access, records consent for new requests and creates private evidence storage. Existing unclaimed requests lack consent timestamps and stay hidden. Never apply the fixture under supabase/tests to a running project.
2. Add `VERIFICATION_ADMIN_IDS` to the Render **backend** as comma-separated Supabase Auth UUIDs of trusted reviewers who have portal accounts. Empty means no reviewers. Use a separate reviewer for each applicant. Marketplace checks now apply regardless of ENFORCE_MARKETPLACE_ACCESS.
3. Open Settings → Installer verification. Submit a synthetic test application with a PDF up to 3 MB. The first version covers one state per application, either statewide or one LGA. Reviewers use the same page to check identity, call the business and references, check registration, credentials, portfolio and area, then record a decision. Feedback is visible to the applicant. Treat uploaded PDFs as untrusted. Review evidence using an isolated viewer. Establish retention and deletion procedures before collecting live evidence.
4. Test with an approved unpaid trial and two approved paid test workspaces. Submit a consented lead. Confirm that the trial sees no leads and only an eligible claimant can see contact details. Suspend the winner to confirm access ends. Approval expires after one year or at the end of the credential date in Lagos, whichever comes first.
5. Run `psql -X -f supabase/tests/marketplace.sql` from the repository root only in an empty disposable PostgreSQL instance. The fixture creates stub roles, schemas and tables. It uses synthetic customers.

Migration 005 covers lead access. Migration 009 adds write restrictions to assessment and customer tools. Multi-quote requests use the additional migration below.

## Marketplace alert worker and contact deadlines

Use the two marketplace migrations above together. Enable `LEAD_ALERTS_ENABLED=true` on an always-running backend and build the client with `VITE_LEAD_ALERTS=true`. The worker uses the existing server-side `CLIENT_URL`, `RESEND_API_KEY` and `REPORT_FROM`. Email alerts default to the eligible installer’s confirmed account email. Settings → Local lead alerts controls email and Telegram separately. No alert contains the customer's details. The portal refreshes its lead count and open list every 30 seconds while visible.

The worker runs approximately every 15 seconds while the server is awake. It releases uncontacted claims after 24 hours. Mark contacted and Convert to customer each count as an initial action. The database blocks access at expiry even when processing is delayed. A customer can opt in to one replacement installer. Otherwise the request closes. The initial installer cannot reclaim it. The second claim closes on expiry. Existing requests default to no reassignment.

Use a staging bot for optional Telegram testing. Set backend-only variables `TELEGRAM_BOT_NAME` (username without @), `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (at least 32 random URL-safe characters). Register the bot’s HTTPS webhook at `/api/alerts/telegram` using Telegram setWebhook with the same secret_token and message updates. Do not use the Paystack webhook secret. Pair in Settings, open the one-time link in a private chat within ten minutes, press Start and return to the portal. Disconnect in Settings or send /stop. No bot configuration is needed for email-only operation.

Inspect gs_lead_alerts for sent, skipped, failed or pending (null) outcomes. The worker checks eligibility again before delivery, leases jobs for two minutes and retries errors with backoff. Email uses a stable provider idempotency key. Telegram may duplicate a notification after a network timeout. Test with synthetic leads and dedicated test recipients before deployment. Check that no alerts are sent for an already-claimed request and that past claimants lose access after timeout.

## Paid quotation comparisons

After the four original migrations and marketplace migrations 005 and 006, apply `supabase/migrations/202612220007_comparisons.sql` on staging. The updated disposable database fixture expects all three marketplace migrations. Keep the production comparison flags off until the complete test-mode journey has been verified.

- Enable `BILLING_ENABLED=true`, `LEAD_ALERTS_ENABLED=true` and `COMPARISONS_ENABLED=true` on the backend. Build the frontend with `VITE_BILLING_ENABLED=true`, `VITE_LEAD_ALERTS=true` and `VITE_COMPARISONS_ENABLED=true`. Use the existing Paystack test secret, webhook and Resend sender. No additional subscription plan is required.
- From a calculator result, request an email link and open it. Choose a state and LGA and confirm anonymous sharing. The link can create one request. The customer can cancel before starting checkout. No PDF purchase is needed. A fresh link from /reports recovers all comparisons for the verified email.
- In Leads, eligible installers reserve one of three slots per request. Each workspace can reserve once. An expired reservation opens capacity for another workspace after 72 hours. New submissions end seven days after the request. Submitted offers are final. Only the selected workspace sees the customer's name and email.
- After two eligible quotations, the worker sends a ready notice. Test ₦1,000 checkout, callback and webhook replay with test credentials. A third quote arriving before selection is included. Validate that the installer and customer can see each other's contact details only after explicit selection. GridScale collects no installation payments.
- Comparison payments are recorded on gs_comparisons using a unique cmp- reference, amount in kobo and paid_at. Reopening checkout reuses the stored authorization URL. If initialization failed before an URL was issued, retry after two minutes. Reconcile an expired provider checkout before attempting a replacement. The verification endpoint remains available for in-flight transactions while the comparison UI is disabled.

## Platform administration

Apply `supabase/migrations/202612220008_admin.sql` on staging after marketplace migrations 005, 006 and 007. The migration uses the existing foreign key from gs_charges to gs_orders. Deploy the updated backend and frontend together. Keep Paystack in test mode during verification.

1. Set `PLATFORM_ADMIN_IDS` on the Render **backend** to the comma-separated Supabase Auth UUIDs of confirmed administrators. Leave it empty to disable the dashboard, guest complaint intake and extra failure tracking. Never put the list in a Vite variable. Access to installer evidence and decisions still requires `VERIFICATION_ADMIN_IDS`. Put your UUID in both lists if you handle both roles.
2. Use the existing Paystack endpoint ending in `/api/billing/webhook`. Include `invoice.payment_failed` alongside `charge.success` in the event selection. See [Paystack webhook events](https://paystack.com/docs/payments/webhooks/#types-of-events). No additional plan or email key is needed.
3. Sign in and open Settings → Installer verification → Platform administration, or visit `/admin`. Existing `/installer/admin` bookmarks redirect to the dedicated workspace. Serve the frontend SPA for direct requests under `/admin/*`. Check that a reviewer outside the platform list cannot load the dashboard and an administrator outside the reviewer list cannot obtain evidence or decide applications.
4. Use synthetic data to check revenue and customer history against a report purchase, a comparison and a subscription renewal. Verify replay of a signed failure event leaves one invoice record. Trigger a report email failure on staging and verify that the worker removes the report from the delayed list after successful retry.
5. Request a private link at `/reports` with the customer's email. Choose **Report a problem** for a paid report, a non-cancelled comparison or a claimed introduction with that email. The form lists the 100 most recent matching records. Phone-only introductions need manual support. Each record can have one open complaint per email. After review, save an internal resolution. No reply is sent automatically. A separate reviewer decision with installer-visible feedback suspends marketplace access without cancelling a subscription.

**Reading the dashboard**

- All amounts are stored in kobo and displayed in naira. Month boundaries use Lagos time. Gross totals include first charges, renewals and paid comparisons before refunds and fees. After migration 009 only verified live charges count toward gross totals. Monthly plan value uses current prices for active subscriptions with verified live payments. It does not predict successful renewals.
- The customer list covers guest report and comparison records. Installer-owned customer files stay outside this dashboard. Use Transactions to find a subscriber by exact billing email or an individual charge by reference.
- Failed checkout status requires a matching failed Paystack verification. Unconfirmed includes pending and abandoned checkouts. Signed invoice failures are historical events keyed by invoice code and may include unmatched invoices. Failure tracking starts when enabled. Review the provider records before contacting a customer about an outstanding balance.
- Report delivery shows paid reports with a recorded worker failure or no email acceptance after five minutes. Acceptance indicates that the email provider took the message for delivery. Inbox delivery and later bounces are outside this view. Existing automatic retries continue.

## Subscription access and revenue classification

Apply the local file `supabase/migrations/202612240009_subscriptions.sql` after migrations 001–008. SQL is maintained outside GitHub. Use the Supabase SQL Editor on staging first. The script requires the existing workspace, billing, catalogue, engineering, proposal and admin schemas. It applies restrictive write policies immediately, so deploy the matching API and frontend in the same maintenance window. Keep the previous SQL files available for rebuilding a fresh environment.

- Check trial dates before rollout. Existing trial clocks continue. Once the 14 days end, installers can read saved records, view proposal history, download saved quotes, revoke private links, update their own account, and subscribe. New calculations, project changes and new sharing require active access. Lead access still requires a current approval and paid plan.
- Keep `BILLING_ENABLED=true` on the API and `VITE_BILLING_ENABLED=true` on the frontend. Keep the Team flags off until shared accounts are ready. Test subscription checkout and settlement require `ALLOW_TEST_SUBSCRIPTIONS=true` on an isolated staging backend with its own database and test key. Such payments grant real workspace privileges in that database. Never enable that flag on production or reuse staging workspaces for production. Test report checkout remains available with test credentials.
- The backend checks the domain in the verified Paystack transaction before settlement. Old payments without a verified mode stay unclassified and contribute zero to live totals. Live monthly plan value counts active workspaces whose latest classified plan payment was live. All workspace counts include test workspaces. Keep the provider environment and plan codes consistent across pending checkouts.
- Configure the existing signed Paystack webhook for `charge.success`, `subscription.create`, `subscription.not_renew`, `subscription.disable` and `invoice.payment_failed`. [Paystack subscription events](https://paystack.com/docs/payments/subscriptions/) inform the status in Settings. Installers cancel through Paystack's subscription emails. A cancellation or failed renewal preserves time already paid for. A verified successful renewal updates the existing entitlement. The portal checks on focus and every minute while visible.
- To enable email reminders, set `TRIAL_REMINDERS_ENABLED=true` on the always-running backend after confirming the Resend sender, CLIENT_URL and trial dates. One notice is due in the final 72 hours and another in the last 24 hours. Late starts skip the earlier notice. A worker leases one job per 30 seconds and retries after 10 minutes. Extending the expiry creates a new schedule.
- In **Admin → Installer access**, find a confirmed account by email. A platform administrator can add 1–30 days to an unpaid trial or 1–365 days of complimentary single-user tools. The administrator records an internal reason. Grants are logged in gs_access_log. Self-grants, active paid accounts and suspended installers are excluded. Grants carry no lead privileges.
- Verify an expired fixture can still view customers and download saved documents. Confirm a direct write is denied. Test renewal and cancellation using signed test events. Run the browser fixture using the isolated build instructions in server/tests/browser/portal.mjs with VITE_BILLING_ENABLED=true and the `--subscriptions` argument. The SQL tests require a disposable database only.
