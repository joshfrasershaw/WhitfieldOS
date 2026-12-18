# Google reporting (Search Console + GA4)

WhitfieldOS can show Google Search Console and GA4 reporting on the
Dashboard **Marketing Performance** card and the **Marketing Performance**
page (`/marketing`): organic clicks, impressions, click-through rate,
average position, top search queries and pages, sessions, users,
conversions/key events, sessions by channel and most-viewed pages — last
28 days against the prior 28 days.

It is **read-only**. The Worker authenticates as a Google Cloud service
account with the `webmasters.readonly` and `analytics.readonly` scopes.
There is no write access to either property, and no Google Ads yet (that
needs a separate developer-token approval from Google).

Until the settings below exist, the card simply says "Google reporting
not connected" — no placeholder numbers are ever shown.

## One-time setup (the only part that needs a human)

You need the Google account that owns the Whitfield Search Console
property and GA4 property, plus access to the Cloudflare dashboard for
the `whitfieldos` Worker.

### 1. Google Cloud project and APIs

1. Go to <https://console.cloud.google.com/> and create a project
   (e.g. "WhitfieldOS reporting"), or select an existing one.
2. **APIs & Services → Library**: enable both
   - **Google Search Console API**
   - **Google Analytics Data API**

### 2. Service account and key

1. **IAM & Admin → Service Accounts → Create service account**
   (e.g. name `whitfieldos-reporting`). No project roles are needed —
   access is granted per property in step 3.
2. Open the service account → **Keys → Add key → Create new key → JSON**.
   A JSON file downloads. It contains `client_email` and `private_key`.
3. **Treat that file like a password.** The private key goes only into
   Cloudflare Worker secrets (step 4) — never into git, chat, email or
   the frontend. Delete the downloaded file once the secrets are set.

### 3. Grant the service account access to the properties

Use the service account email (`...@....iam.gserviceaccount.com`):

- **Search Console** (<https://search.google.com/search-console>):
  select the Whitfield property → **Settings → Users and permissions →
  Add user** → paste the service account email → permission
  **Restricted** is enough for reporting (Full also works).
- **GA4** (<https://analytics.google.com>): **Admin → Property access
  management → + → Add users** → paste the service account email →
  role **Viewer**.

### 4. Cloudflare Worker secrets and variables

In **Workers & Pages → whitfieldos → Settings → Variables and Secrets**
(runtime settings, not build-time), add:

| Name                                 | Type   | Value                                                                                                                                                                  |
| ------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`       | Secret | `client_email` from the JSON key                                                                                                                                       |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Secret | `private_key` from the JSON key (the whole `-----BEGIN PRIVATE KEY-----...` block; literal `\n` escapes are accepted)                                                  |
| `GOOGLE_SEARCH_CONSOLE_SITE`         | Text   | The exact Search Console property, e.g. `sc-domain:whitfieldplumbing.co.uk` for a domain property, or `https://www.whitfieldplumbing.co.uk/` for a URL-prefix property |
| `GA4_PROPERTY_ID`                    | Text   | The numeric GA4 property ID (see below)                                                                                                                                |

Save and deploy. Or from a terminal with Wrangler:

```sh
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_EMAIL
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
npx wrangler secret put GOOGLE_SEARCH_CONSOLE_SITE
npx wrangler secret put GA4_PROPERTY_ID
```

### Finding the IDs

- **GA4 property ID**: GA4 → **Admin → Property settings** → "Property
  ID" (a number like `123456789`). It is **not** the `G-XXXXXXX`
  measurement ID.
- **Search Console site string**: Search Console property selector. A
  domain property is `sc-domain:whitfieldplumbing.co.uk`; a URL-prefix
  property is the full URL including scheme and trailing slash, exactly
  as verified.

## How it behaves

- `GET /api/google/reporting` returns both sources. It requires the same
  verified staff Cloudflare Access identity as the ServiceM8 routes and
  fails closed (503/401) without it; Google is never contacted first.
- Each source is independent: if only Search Console is configured, GA4
  shows as not connected, and vice versa. A failure in one source shows a
  sanitised error on the card without hiding the other source.
- Search Console windows end 3 days ago (its data lags); GA4 windows end
  yesterday. The card labels the actual date range.
- Results are cached in the Worker isolate for up to an hour, and the
  access token is reused until near expiry, so normal dashboard use is
  far below Google's free quotas. There is no per-call cost.
- If the card reports a 403, the usual causes are: the service account
  email hasn't been added to that property, or the API isn't enabled in
  the Google Cloud project. A 404 usually means the site string /
  property ID doesn't match the property exactly.
