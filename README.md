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

| Response field | Expected value | Calculation |
| --- | ---: | --- |
| `energy.annualKWh` | 350.4 kWh | 2 × 60 W × 8 h × 365 ÷ 1,000 |
| `grid.annualCost` | ₦17,520 | 175.2 kWh × ₦100/kWh |
| `generator.annualCost` | ₦96,360 | 175.2 kWh ÷ 2 kWh/litre × ₦1,000/litre, plus 10% maintenance |

The model allocates half the annual demand to each source in this scenario. The 12-hour inputs describe source availability. Appliance operating time comes from the separate eight-hour input. The response also includes the solar breakdown and comparison.

## Verification

The [server tests](server/tests/) cover energy, costs, cash flow, and the calculation endpoint. The integration suite checks the worked example and verifies HTTP 400 responses for an empty appliance list, source hours totaling more than 24, and zero solar capital cost. The [CI workflow](.github/workflows/ci.yaml) also installs, lints, builds, and tests the client.

## Engineering tools and workspace preview

The authenticated installer route `/installer/engineering` supports preliminary PV, battery, inverter, hybrid operating cost, project margin and investment estimates. Example values are editable. Use the same tool to load a saved scenario and compare results. The history lists the 50 latest snapshots across tools for the current owner.

Apply `supabase/migrations/202612190001_workspaces.sql` to a staging Supabase database before enabling persistence. It assumes public.installers.id matches auth.users.id. Existing confirmed installers receive a trial starting at migration time. Future trials start at confirmation. This migration records eligibility only. It leaves existing installer records in place and does not enable shared customer access.

- Build the client with `VITE_WORKSPACE_STATUS=true` to preview the owner's plan in Settings.
- Set server `ENFORCE_MARKETPLACE_ACCESS=true` to require an approved workspace with unexpired payment and verification for all Express installer lead endpoints. This blocks existing installers without those records. Checkout and reviewer workflows are pending.
- Before marketplace rollout, restrict direct Supabase access to existing leads and audit existing policies. The Express preview redacts unclaimed contacts but cannot change direct database access. Do not enable public marketplace onboarding until database policies, approval, subscription provisioning and location filtering are implemented.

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
- Test an installer subscription in Settings. Confirm the initial charge, callback replay, renewal and billing history. Check the provider's transaction verification response includes the selected plan code and customer code. Access dates currently advance one calendar month from each successful charge. Confirm renewal dates with Paystack, particularly for month-end dates.

Keep ALLOW_LIVE_PAYMENTS unset. Before a live rollout, complete workspace entitlement enforcement across existing APIs and direct Supabase policies, team invitations, cancellation and plan changes, failed-payment handling, refunds and reconciliation. Configure email abuse limits, retention for unused report requests and monitoring for delivery retries. The checkout guard prevents simultaneous plan initialization within 30 minutes. Verify expired provider sessions cannot still be paid before accepting real payments.
