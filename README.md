# WhitfieldOS

The business control tower for **Whitfield Plumbing, Heating & Cooling**.

V1 is a complete, responsive visual application foundation: a Dashboard and departmental workspaces including working offline tools. It opens directly into the Dashboard. All business areas are navigable; every metric and data workspace is an honest empty state.

**No live business data, integrations, authentication, AI, backend or database is included.** UI controls navigate, search pages, switch views and explore the empty workspace; they do not create operational records or change external systems.

## Local development

Requires Node.js **22.12+** (Node 24 LTS recommended) and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To bind to all interfaces in a development container, use `npm run dev -- --host 0.0.0.0`. No environment variables or credentials are required.

```sh
npm run lint          # TypeScript / React lint rules
npm test              # Navigation and future access-metadata contract tests
npm run build         # Type check and production build in dist/
npm run preview       # Serve the built application locally
npm run format:check  # Consistent source formatting
```

## Browser tests

```sh
npx playwright install --with-deps chromium
npm run test:e2e
```

The browser suite builds the app, serves its production output, checks every route at desktop (1440px), tablet (768px) and mobile (390px), tests key controls, detects console errors and page overflow, and checks representative workspaces with axe's WCAG A/AA rules. Automated accessibility checks supplement manual review; they do not constitute a certification.

If Chromium is already installed, use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:e2e`. Tests use two workers. Diagnostic traces and dashboard screenshots are written to the ignored `test-results/` directory.

## What is included

- Graphite sidebar with seven collapsible navigation groups, active states, desktop collapse and a mobile drawer.
- Shared design tokens, responsive white-surface workspaces, consistent empty states and Lucide icons.
- Dashboard: seven KPI cards, jobs, location preview, management attention, capacity, commercial pipeline, marketing, renewals, activity, quick access and assistant entry point.
- Purpose-specific diaries, triage flow, stock and record tables, pipeline boards, analytics frames, content calendar, directories and documents workspace.
- Nine-system integration directory. ServiceM8 now supports staff-gated, read-only connection testing and exact-name customer lookup. The other eight integrations are not connected.
- Global page search (button or Ctrl/Cmd+K), notification/profile dialogs, keyboard navigation, focus treatment, a skip link, not-found page and render error boundary.
- Cloudflare Workers static-asset configuration, Pages compatibility and CI validation.

## Social media scheduler

The Social Media tab holds the Facebook posting schedule (Instagram cross-posts follow once connected). Whitfield closes for Christmas from 22 December and reopens 4 January, so there are no New Year or closure-period tip posts and no emergency-cover claims — Christmas Day carries only the approved simple Merry Christmas caption; only approved captions are used: calendar and list views, photos and captions, and four statuses — awaiting approval, needs content, scheduled and posted. Posts can be added, edited and removed in the tab.

Approved post templates (Google/Checkatrade review, boiler servicing, meet the team, join the team, Worcester 4000, family-run/local, Merry Christmas) live in `src/lib/socialTemplates.ts`. Staff drag a template onto a calendar day, or use its Add button, and the new post opens in the editor with image and caption already loaded, awaiting approval at 07:30 weekdays / 09:00 weekends. Review templates carry the standard reviews caption; the reviewer graphic is swapped per review with the editor's photo picker. Post images are embedded as base64 data URIs in the generated `src/lib/socialImageData.ts`, so the scheduler ships entirely as text and needs no binary assets deployed; the Social Media tab is lazy-loaded so the image data only downloads when the tab is opened. The image originals live locally in `public/social/` (gitignored). To add a newly approved template: put its image in `public/social/`, run `node scripts/social-image-data.mjs` to regenerate the embedded copy, register it in `socialImages` in `src/lib/socialImages.ts`, add any new agreed caption there (exported via `socialCaptions`), then add one entry to `socialTemplates` — the template tests check the image exists, the caption is present, and no heat-pump content is included.

The Dashboard carries a Social Media overview (followers, recent and top post performance, next scheduled post, and actions needed such as comments to check and posts awaiting approval) fed by `src/lib/socialInsights.ts` — currently a snapshot of Facebook insights from 18 December 2026, clearly labelled as such, behind the same repository pattern so live data can replace it at the D1/API step.

Edits currently persist in the browser's localStorage, seeded from the schedule in `src/lib/socialSchedule.ts`, so they are not shared between devices or people and do not change posts already scheduled on Facebook/Instagram. The UI accesses data only through `src/lib/socialScheduleRepository.ts`; replacing that localStorage implementation with a Cloudflare D1-backed Worker API is the planned route to a shared source of truth, without UI changes.

## Architecture

```text
src/
  components/         Shared application layout, panels, headers and empty states
  config/             Central typed navigation and future role metadata
  features/           Dashboard and purpose-specific module workspaces
  styles.css          Tailwind integration, design tokens and responsive styling
  main.tsx            Router, app entry point and render error boundary
public/               Typographic favicon
tests/                Cross-viewport browser and accessibility tests
```

See [architecture and future integration points](docs/architecture.md) for extension guidance and design decisions.

## Cloudflare Workers staging

For a Git-connected Worker (the Cloudflare flow with a deploy command):

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Environment variable: `NODE_VERSION=24`
- Branch: `main`

`wrangler.jsonc` serves `dist` as static assets with native single-page-application routing. The server-side entry point is `worker/index.ts`. It serves a minimal public health endpoint and read-only ServiceM8 routes protected by verified Cloudflare Access tokens; other API routes are closed. No API credentials are shipped in the browser app, and no Cloudflare Vite plugin is needed. Keep the project name `whitfieldos` to match the existing Worker. Cloudflare supplies a free `workers.dev` staging URL.

Do not add a wildcard `/index.html` redirect: Workers rejects that rule as a redirect loop. The explicit Wrangler configuration also prevents automatic framework setup from rewriting the Vite project during deployment.

## Cloudflare Pages

Cloudflare Pages can host the frontend only. Runtime secrets and the server-side API require the Workers deployment described above. For a frontend-only Pages deployment:

- Build command: `npm run build`
- Output directory: `dist`
- Use Node 24 (or at least 22.12).
- Root directory: repository root.
- Pages provides its built-in SPA fallback because this app has no top-level `404.html`. No `_redirects` file is needed.

A staging deployment has previously been created. Confirm the latest successful Cloudflare deployment when checking which revision is live. A production access-control decision is required before introducing real internal business information; the application currently has no authentication.

## Scope and limitations

A staff-gated ServiceM8 connection test and exact-name customer lookup are implemented. Xero, Google and other integrations remain disconnected. There are no customer/employee records, financial transactions, generated AI answers, or pretend live alerts. The location view is an abstract labelled preview, not a live map. Dashes mean unavailable data, not zero. Calendar navigation is local and does not schedule jobs. Settings describe planned capabilities rather than offering save buttons that cannot save.

The displayed date uses Europe/London. Calendar views use the browser's local calendar. Search indexes application pages only. View selections and navigation collapse state are session UI state and are not persisted. Future role metadata is not a security boundary.

## Phase 1.1: Offline management tools

- **Route Planner** (Operations): immediately enter UK job postcodes with no spreadsheet upload. WhitfieldOS bundles 2,856 historic CC0-licensed postcode _district_ centroids; the engine chooses the exact shortest straight-line order for up to 10 jobs, then a fast heuristic for larger runs, with fixed start/end, manual reordering, copyable run and an optional Google Maps link. Importing more precise full-postcode coordinates is optional. **District positions are approximate, not driving distances or journey times.** No paid routing API, subscription, external lookup or automatic ServiceM8 diary import. Job details are not stored.
- **Product & Warranty Registration** (Operations): four entire clickable cards, opening Worcester Bosch's installer guarantee portal for gas boilers, oil boilers and air conditioning, or Gledhill Installer Connect for cylinders, in a new browser tab. Links are built in; no registration form, API, browser-stored configuration or warranty tracking.
- **Call Desk & Customer Handover** (Customers & Commercial): manually capture a caller's number, customer details and enquiry, copy a booking brief, open WhatsApp and open a separately supplied ServiceM8 profile URL. The fields are memory-only. **No automatic caller recognition or customer matching** is implemented, and you must not use this unauthenticated public prototype to store real customer records.
- Dashboard now contains both **Jobs Today** and **Expected Revenue Today** as distinct, unconnected KPIs.

See [delivery roadmap and security gates](docs/delivery-roadmap.md) for the remaining phases.

### Route planner's bundled data

Postcode district centroids derived from [gibbs/uk-postcodes](https://github.com/gibbs/uk-postcodes) (CC0-1.0). District-level coordinates are deliberately approximate and historically sourced; for job-level positioning an operator can load a WGS84 CSV of exact postcodes. The app does not contact this dataset's author or any geocoding API at runtime. The external Google Maps link is a normal browser directions URL, not an API key or billed service. Validate the actual driving route before allocating work.

## Whitfield brand assets and design tokens

WhitfieldOS uses the official company assets supplied for this project, stored locally in `public/brand/` rather than fetched from WordPress at runtime:

- `/brand/whitfield-logo.png` — official Whitfield Plumbing, Heating & Cooling logo, used in the main navigation.
- `/brand/whitfield-van.jpg` — official van illustration, used for van-related imagery (currently the dashboard welcome area).

Primary brand grey is **#565c5d**; accent blue is **#71b0ff**. The application keeps a darker derived action-blue for accessible link text on light backgrounds. Theme tokens live in `src/styles.css`; application-specific logo, sidebar and illustration styling lives in `src/brand.css`. Avoid replacing company assets with generic vans or placeholder logos.

## Triage & Diagnostics — interactive call handling

The triage workspace is now a click-through, NHS 111-inspired call guide based on **curated** content from 67 Whitfield scripts supplied in October 2026. It covers boiler fuel and work type, leaks, toilets, taps, radiators/heating, showers, servicing, new installations, controls and specialist enquiries. Operators answer questions, follow paths into the corresponding script, capture customer details (session-only), and receive a recommended **next administrative action** (diagnostic, service, fixed-price indication, quote, WhatsApp photo request, George review or decline). Safety questions and a permanent gas-emergency shortcut take priority. Handovers remain available at every step, and a copyable summary can be used for an operator to book in ServiceM8. Triage still has no booking or diary synchronisation.

This is **not** an automatic plumbing diagnosis, booking engine, or payment collector. The uploaded source DOCX/PDF and leads spreadsheets were **not** committed to GitHub. Only selected script-derived summaries/pricing are in the public frontend. Some prices conflict with later updates (gas service £179 in old script versus £249 latest; kitchen tap £290 in old script versus £390 mentioned later). These are explicitly flagged, not treated as verified live quotes. Old appointment dates are not presented as available appointments. No real customer details should be used until WhitfieldOS has authentication and data-protection controls.

### Triage WhatsApp photo request and question deduplication

On toilet-leak journeys, the exposed/concealed, leak source and constant/intermittent questions are each asked once as clickable options. An answer identifying a toilet base or waste-pipe leak now stops the ordinary diagnostic script immediately and shows the existing exclusion/referral outcome, rather than asking irrelevant follow-up questions.

**Request WhatsApp photos** opens an externally hosted WhatsApp click-to-chat URL addressed to the customer's number entered in Triage, using a pre-written company message with the Josh sign-off. When no number is available, the operator can enter the customer's WhatsApp number first. The user must send the message manually. The business account to send from is determined by the active WhatsApp/WhatsApp Business login; a `wa.me` link **cannot** force the sender identity. The Whitfield business account number is 01743 624123. No paid messaging API is used, and no customer telephone number is hardcoded or retained beyond the Triage browser tab.

### Shower call routing (October 2026)

Shower pathways now distinguish the **known equipment type** from the **work requested**. Selecting an electric shower does not ask whether it is electric/mixer, a white box, concealed, or rainfall; those are identification cues reserved for the explicit **Not sure what type of shower** route. Electric and rainfall routes instead ask whether the caller needs a fault reviewed, a like-for-like replacement, or a wholly new installation. A report of fluctuating hot/cold water is a **fault**, not proof that a £290 replacement is appropriate: fault outcomes refer for assessment, request photographs and show **no installation price**. The £290 electric and £490 rainfall script figures appear only on a selected replacement route, with suitability/current-price warnings. Generic mixer showers and unknown types receive photos/manager review rather than an invented fixed price. The initial categories are evidence, not medical-style diagnoses; operator should always confirm the actual product before booking.

## Runtime secrets and the ServiceM8 foundation

Cloudflare does not permit runtime secrets on an assets-only Worker. This repository now declares `main: worker/index.ts`, so deploying the latest commit converts the existing project to a Worker with server-side code and static assets.

After that deployment succeeds, open **Workers & Pages → whitfieldos → Settings → Variables and Secrets**, add a **Secret** named `SERVICEM8_API_KEY`, and save/deploy the change. Use the runtime settings, not build-time variables. Never use a `VITE_` prefix, commit a key, place it in frontend settings or paste it into chat. Revoke keys that have been disclosed and store only a replacement securely.

`GET /api/health` returns only a fixed service name and health status. It does not test ServiceM8, expose secret presence/values, authenticate users or return customer records. Unrecognised `/api` routes return JSON 404 responses. Read-only ServiceM8 API routes require verified staff sign-in. Existing application pages continue to use SPA routing.

**The first read-only ServiceM8 connector is implemented.** The Worker calls ServiceM8 only after validating a signed staff Cloudflare Access JWT. It has exactly two upstream read-only GET operations: an account check (vendor.json) and an exact-name customer lookup (company.json), capped at 20 customer matches. No customer records are saved. No customer phone matching, job diary, write operations or financial reporting is connected.

For local Worker validation, run `npm run dev:worker`; Wrangler serves the compiled frontend and runtime together, normally on port 8787. For frontend-only editing, `npm run dev` still works. `npm test` includes the runtime boundary tests. If local provider secrets are needed in a later phase, use ignored `.dev.vars` files; never commit their contents.

### Complete the ServiceM8 connection in Cloudflare

**Cloudflare Access is required before customer information can be retrieved.** A secret alone cannot authorise staff.

1. Under Cloudflare Zero Trust → Access controls → Applications, protect the **entire WhitfieldOS Worker** at https://whitfieldos.joshfrasershaw.workers.dev. Restrict access to specifically approved Whitfield staff email addresses; do not permit everyone or the entire internet.
2. Copy the Access application's **Application Audience (AUD) Tag** and the Access **team domain** (format: https://your-team.cloudflareaccess.com). Confirm the Access policy includes the /api/ routes as well as the application.
3. In Workers & Pages → whitfieldos → Settings → Variables and Secrets, configure the Worker **runtime** bindings:
   - `SERVICEM8_API_KEY`: Secret. The ServiceM8 private API key (never reveal or put in source code).
   - `ACCESS_TEAM_DOMAIN`: Text. The full Access team origin, such as https://your-team.cloudflareaccess.com (no path).
   - `ACCESS_AUD`: Text. The exact application AUD tag copied in step 2.
4. Save/deploy the Worker, sign in through Cloudflare Access, and click **Integrations → ServiceM8 → Test ServiceM8 connection**. It reports a verified account only after a successful ServiceM8 server-side request. **Customers → Find customer** performs read-only exact-name searches after the same staff verification.

**Fail-closed behaviour:** no configured Access domain/AUD → 503; no valid signed JWT → 401 (and no ServiceM8 request); no ServiceM8 runtime key → 503; rejected key or provider outage → sanitised error without upstream response bodies. JWT verification checks RS256 signature against Cloudflare's JWKS plus issuer, audience and expiry. Static-assets Workers do not pass ctx.access, so JWT validation is performed explicitly by the server.

ServiceM8's API documentation specifies that private integrations use X-API-Key on server-side calls. Neither that key nor customer search queries are stored in localStorage, used in Vite variables or committed to GitHub. Authenticated search results are transient and not synced to WhitfieldOS. A future role and privacy review is needed before wider CRM features.

## Google reporting (Search Console + GA4)

The Dashboard Marketing Performance card and the `/marketing` page show
read-only Google Search Console and GA4 reporting (last 28 days vs the
prior 28) via `GET /api/google/reporting`, behind the same staff
Cloudflare Access verification as the ServiceM8 routes. Authentication
is a Google Cloud service account with read-only scopes; credentials are
Worker secrets only (`GOOGLE_SERVICE_ACCOUNT_EMAIL`,
`GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SEARCH_CONSOLE_SITE`,
`GA4_PROPERTY_ID`). Until those are set the card shows "Google reporting
not connected" and no figures. One-time setup steps:
[docs/google-reporting.md](docs/google-reporting.md). Google Ads is not
connected (it needs separate developer-token approval).

## Whitfield App (private customer preview)

Open **Customers & Commercial → Whitfield App** (or Customers → Whitfield App on mobile). This opens the full-screen customer experience at `/passport`, with its own Home, Records, Contact and More navigation and a return to Whitfield OS under More. The staff-only preview is pinned to exactly one ServiceM8 customer by the Worker runtime secret `PASSPORT_CUSTOMER_UUID`. Set it using Cloudflare runtime secrets; never put the UUID or personal documents in source control. No separate customer login is used; existing signed staff Access is mandatory. All PDF requests independently verify that the job belongs to that configured customer and that the attachment belongs to the job and matches an allowed document category.

The app reads job history, issued invoice metadata, document PDFs, and scheduled work orders. It omits explicit system-testing jobs and internal diary documents, notes and messages. Missing documents and failed attachment retrieval are shown separately. Warranty expiry is never inferred, and an appliance model is only presented as a reference from a record, not a verified asset. Booking and contact actions open the company's existing enquiry channels; the preview does not create appointments or process payments.

The app uses the existing official Whitfield logo, a real [Whitfield servicing photograph](https://www.whitfieldplumbing.co.uk/wp-content/uploads/2016/09/boiler-service-5-294x300.jpg) and a resized [Worcester Bosch Greenstar 4000 product photograph](https://www.worcester-bosch.co.uk/professional/support/image-library/download/4000-left). Both photos are served locally so no customer browsing data is sent to the image hosts. The product image is marked as illustrative when the model is not mentioned in the records.

### Customer-supplied heating details

The Whitfield App's **Your heating system** screen lets the preview customer add or edit their own boiler details, independently of ServiceM8 service history. The staff customer detail screen at `/clients/:id` reads the same record, keyed by the ServiceM8 company UUID. One record per customer is currently supported. It is clearly customer-supplied and does not establish warranty validity or engineer verification.

The Worker uses its `HEATING_DB` D1 binding; apply `migrations/0001_customer_heating.sql` to an empty database before enabling the feature. For a local Worker test, use `npx wrangler d1 migrations apply whitfield-heating-records --local`. The preview write route accepts no customer ID and uses the configured server-side customer secret. Staff customer lookups require signed Access. Future customer access must use an authenticated per-customer identity mapping rather than making these staff-only routes public.
