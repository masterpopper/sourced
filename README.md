# Seller platform waitlist — configured for the shared D1 database

The landing page explicitly says **Coming soon** and **the app is not released yet**. It collects opt-in emails, optional seller category and campaign source in a shared private seller-platform D1 database. No payments, user accounts, custom domains for sellers, Supabase project, AI calls, or paid API required for the waitlist. There is no pretend signup counter. Brand name is configurable; "Catalog Studio" is a working name. The existing business website is NOT modified or replaced by this package.

## Publish today (new seller-platform Worker, not your old SourceHaul / Velora Worker)
Use the account of the legally authorized business owner/guardian. Make sure the operator accepts the privacy text and can honor deletion requests. Don't paste any account secrets into chat. No live customer email should be used for testing.

1. Unzip; open a terminal in the waitlist folder on your computer. Install Node.js if needed, then `npm install`, `npx wrangler login`.
2. Your supplied seller-platform database ID is already in wrangler.jsonc. Do NOT create another database. Run `npx wrangler d1 migrations apply seller-platform --remote` and confirm this is the new seller-platform database, not Velora or another project. Both app and waitlist tables are created using the same versioned migrations.
3. Keep SIGNUPS_ENABLED false while configuring. Run `npx wrangler deploy` to create the new Worker, then:
   - `npx wrangler secret put RATE_SECRET` — use a random secret at least 32 characters.
   - `npx wrangler secret put ADMIN_EXPORT_KEY` — a **different** random secret at least 32 characters. Keep it private and safe.
   - `npx wrangler secret put CONTACT_EMAIL` — business/contact email monitored by the legal account operator. It will be public on the privacy page. Choose a business address, not a personal address.
   - In wrangler.jsonc set the BRAND variable to the name you want shown; default is Catalog Studio. Set SIGNUPS_ENABLED to "true" when ready.
   - Run `npx wrangler deploy` again.
4. Open your exact workers.dev URL with /waitlist. Test it on your phone and private browser. Join using a disposable *authorized test email you control*, check /waitlist/admin with the admin export key, confirm exactly one row, try a duplicate, use the private removal link, then export again to confirm deletion. Test no consent and invalid email; confirm the privacy page shows correct contact. No signup needs to be manually emailed now.
5. Use the workers.dev URL for waitlist promotion immediately if necessary, no new domain purchase.

## Reuse the old domain for the new business
The owner specified that the old site is being replaced. Verify the exact registered hostname before routing (previously typed sourcedhual.com). Back up the old source, existing bindings and routes first. Deploy the new seller-platform Worker to workers.dev, configure secrets, and verify signup/export/removal before changing the root domain. Then use the Cloudflare zone's Domains & Routes configuration to connect the verified hostname to the new Worker at the root. Do not delete the old Worker or database; keep them available for rollback. If the hostname already uses a Custom Domain or route, verify and intentionally switch the mapping. The root and /waitlist both serve the waitlist today.

When the full app launches, the replacement package targets the SAME seller-platform Worker and D1, retaining /waitlist, /waitlist/admin and removal links. Product images will use separate R2 object storage; passwords and authentication use Supabase Auth, never D1 plaintext. No second D1 database is needed.

## Owner workflow
- The public signup list is not visible. Visit /waitlist/admin and enter your admin export key to download a CSV privately. No email or unsubscribe token is in the public page or CSV.
- Only opt-in records are stored, with duplicate detection and daily per-source-IP hashed rate counters (cron removes expired counters). This is basic anti-abuse, not a guarantee against bot traffic; check abnormal traffic. Email ownership is not verified: don't import the list blindly into a bulk marketing campaign. If sending launch updates, first use a reputable opt-in/double-confirmation workflow, honor removal requests, identify the business and include an unsubscribe mechanism. Never purchase or upload unrelated contact lists. Lawful email sending and account setup are the legal owner's responsibility.
- A newly created signup shows a private removal link; GET shows confirmation, POST deletes the entry. Duplicate signups cannot replace the original removal token; use the original link or monitored operator email. The privacy page describes the data collected, purpose and planned deletion within 90 days of launch decision. The operator must actually remove records no longer needed and handle lawful requests, including exported copies.
- If the waitlist grows, review Cloudflare usage and consider an owner-approved spam prevention flow. Don't turn on automatic paid resource upgrades.
- Optional campaign attribution: append ?utm_source=instagram, ?utm_source=tiktok, ?utm_source=youtube, or ?utm_source=facebook to the verified public /waitlist URL. CSV includes source.

## Test results
Both Node integration suites passed using actual SQLite schema and SQL, including consent required, signup persistence, duplicates, fake bot form, private CSV export, removal confirmation and deletion, request-origin guard, disabled/configuration guard, source sanitation, rate limit, CSV injection escaping. Real Cloudflare account and public domain have not been deployed or verified by the assistant. The included Worker file is plain ES module JavaScript; no additional runtime package.

Browser QA: local waitlist rendered, submitted a fictional test signup and verified confirmation, then removed it through the private removal link. Corrected browser form referrer policy and rechecked successfully.
