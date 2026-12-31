# Installer design studies

The release adds /installer/engineering and /admin/equipment workflows to the existing Render frontend and API. Apply the local Supabase migration `202612250010_engineering.sql` once after the subscriptions migration, before rolling out the server and client. SQL stays out of Git. The service uses existing Supabase credentials, PLATFORM_ADMIN_IDS, NASA POWER and Nominatim configuration. There are no additional payment or email settings.

## Staging checks

1. Sign in as an administrator. Open Equipment and inspect the manufacturer link for a specific model. Record a supplier URL, observation date and NGN price. Listings older than 30 days are flagged. Confirm the exact SKU and availability with the supplier.
2. Sign in as an installer with write access. Open Engineering tools → Equipment & pricing. Set selling prices and optional private costs for the selected module, inverter and battery. Shared market observations never populate customer prices automatically.
3. Open a customer with an assessment. Choose Design solar system. Check imported quantities and power. Confirm the load names, whole hours of operation, power factors, single appliance startup multipliers and critical loads. Assessments can lack names or times. The schedule repeats daily and does not model simultaneous motor starts.
4. Enter state and LGA. Compare the returned coordinates and source against the site. Missing monthly data falls back to a flat worst-month estimate, including a national default of 3.8 hours when the state is unlisted. Check roof dimensions, temperature assumptions, cable routes and energy rates. For off-grid operation set grid hours to zero.
5. Compare Essential, Balanced and Extended. Save and reopen a revision. Change prices and verify the older document keeps its original values. An active trial can use its own projects. An expired workspace should only read saved results.
6. Review all four PDFs and confirm a proposal contains no cost or margin data. Resolve failed checks and missing prices before importing a linked draft into the quotation editor. Verify VAT, materials, labour, terms and any existing line items before saving. This feature never sends a proposal or collects an installation payment.

## Engineering review

Treat every result as a preliminary estimate. Have a qualified engineer review representative Nigerian residential and SME cases against site measurements and current manufacturer manuals before releasing this workflow for production use. Record tested model revisions, measured and expected results, tolerances, reviewer and date. Review does not automatically carry over to new equipment revisions.

- The study covers a single 230 V inverter within 20 kVA. Each active MPPT uses one equal-length string. The Deye screen uses the lowest tracker limits for every tracker. Bifacial test conditions are a screening case. Verify local temperature extremes, corrected Isc, surge VA and duration, DC voltage ranges, discharge curves, BMS protocols, protection and commissioning settings.
- Storage covers the largest scheduled rolling energy window. Extended doubles the window up to 24 hours. The battery starts at minimum usable charge. A daily sinusoidal generation profile distributes monthly mean horizontal irradiation over twelve hours. The model omits actual tilt, partial shading dynamics, multi-day weather, ageing and dispatch controls.
- Cable drops are simplified two-conductor resistive estimates. The AC check compares entered breaker and derated ampacity values. It does not select protective devices. Confirm fault levels, disconnect times, earthing, surge protection, RCD type, structural capacity, access and local requirements separately.
- Financial results use pre-VAT selling prices, constant tariffs, flat annual maintenance and a constant discount rate. Only displaced grid and generator purchases count as savings. Include all project costs and verify replacement, fuel, taxes and finance assumptions separately.
- Source URLs and ratings are stored with each design. Reference-only SKUs and additional BOQ items do not receive automated compatibility checks. Manufacturer changes and user-supplied data need independent verification. The project list shows the latest 100 saved revisions.
