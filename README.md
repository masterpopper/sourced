# Sourced Haul v1.8 — production update

## Upgrade the existing live site (do not create a new Worker or database)

1. Cloudflare → Storage & databases → D1 → seller-platform → Studio.
   Open **UPGRADE-v1.8.sql**, copy everything into Studio, then choose **Run all in transaction**. This adds two tables and backfills existing cover photos. It does not erase any listings, accounts or waitlist entries.
2. Upload this package's contents to the root of your existing GitHub repository, replacing the older files. Keep the folders in the ZIP at the root. Your existing Cloudflare GitHub build deploys it. Do not delete the D1 database.
3. Verify [health](https://sourcedhaul.com/api/health) returns storage ready, launched true, registration true and ai off. Billing must only report true when the live Stripe credentials and prices are configured. Open [the site](https://sourcedhaul.com) and sign in.
4. Test a free product with no price, two photos, a selected thumbnail, public/draft/sold status; publish, open its product link in a separate phone browser, tap another image and return to the store. Test account deletion only on a disposable account.
5. Verify Stripe Checkout shows the correct live price and tier before customers pay. For actual payment, the responsible account owner must complete their own checkout and confirm that the signed webhook activates the right tier. Do not make a second checkout to fix pending activation.

**No AI service or AI API calls are used.** No AI usage charges from Sourced Haul. Existing Workers, D1 and Resend usage/plan charges still apply independently.

The existing app uses the same `sourced` Worker, `seller-platform` D1 database, existing Resend runtime secret, and existing Stripe secrets. Wrangler already sets the public app, registration, billing and Sourced Haul subdomain switches to true. The legacy pilot switch is false. No need to set those manually.

| Plan | Monthly price | Products | Photos / product | Branding removal | Custom domain |
|---|---:|---:|---:|---|---|
| Free | $0 | 3 | 2 | No | No |
| Plus | $9.99 | 25 | 5 | Yes | No |
| Pro | $19.99 | 100 | 8 | Yes | 1, subject to availability once SaaS configured |

Each account has one storefront, optional seller-chosen public contact methods, style preferences, logo, and a 30-day sign-in cookie. Each product can have an optional price. Marking sold automatically hides the item from buyers but preserves the seller’s record. Duplicate makes a private draft with its own image copies within plan limits. Free storefronts include a small Create your own store link. Existing inventory and extra images are retained when a plan downgrades; only the current allowance is shown publicly. D1 compressed photo and logo storage shares the existing 300 MiB safety cap.

## Stripe (existing configuration)
Keep the following runtime secrets in Cloudflare Workers & Pages → sourced → Settings → Variables and secrets. Do not put API keys in GitHub:
- STRIPE_SECRET_KEY (live key)
- STRIPE_WEBHOOK_SECRET (for https://sourcedhaul.com/api/stripe/webhook)
- STRIPE_PLUS_PRICE_ID (the $9.99/month USD price)
- STRIPE_PRO_PRICE_ID (the $19.99/month USD price)
- RESEND_API_KEY

The billing server verifies exact amount, monthly interval, currency and live mode before checkout, prevents overlapping checkouts, and refreshes entitlements via signed webhooks. Existing Stripe customer portal settings must allow plan changes/cancellation. Paid account deletion requires no active/nonterminal Stripe subscriptions or open checkout sessions; Stripe's required payment records are not deleted.

Stripe permissions: Customers Write, Checkout Sessions Write, Billing Portal Sessions Write, Prices Read, Subscriptions Read. The webhook events are checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed. Use your existing endpoint, not another one.

## Custom domains — one-time Cloudflare setup
See **CUSTOM-DOMAINS.txt**. Built-in Pro domain provisioning and capacity checks are included, but remain unavailable until the required scoped Cloudflare token and SaaS routing are configured. Do not advertise the feature as active until a real domain successfully connects and the storefront is verified. Each active or pending reservation counts toward the 50-slot cap.

## Verification
Run `npm test` (Node 24). Tests use isolated SQLite and mocked Stripe, Resend, Cloudflare and DNS; no real payment or DNS changes. Mobile browser harness: `CHROMIUM_PATH=/path/to/chromium node tests/browser-check.mjs`. See VERIFICATION.md for actual results.
