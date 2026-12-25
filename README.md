# Seller platform waitlist — configured for the shared D1 database

The landing page explicitly says **Coming soon** and **the app is not released yet**. It collects opt-in emails, optional seller category and campaign source in a shared private seller-platform D1 database. No payments, user accounts, custom domains for sellers, Supabase project, AI calls, or paid API required for the waitlist. There is no pretend signup counter. True storage success is checked before displaying confirmation. Brand name is configurable; "Sourced Haul" is a working name. The existing business website is NOT modified or replaced by this package.

## Publish today (new seller-platform Worker, not your old SourceHaul / Velora Worker)
Use the account of the legally authorized business owner/guardian. Make sure the operator accepts the privacy text and can honor deletion requests. Don't paste any account secrets into chat. No live customer email should be used for testing.

1. Unzip; open a terminal in the waitlist folder on your computer. Install Node.js if needed, then `npm install`, `npx wrangler login`.
2. Your supplied seller-platform database ID is already in wrangler.jsonc. Do NOT create another database. Run `npx wrangler d1 migrations apply seller-platform --remote` and confirm this is the new seller-platform database, not Velora or another project. Both app and waitlist tables are created using the same versioned migrations. This repair adds 0003_waitlist_email.sql; apply it before uploading the updated Worker. Do not delete or recreate the database.
3. Signups are automatically blocked until DB tables and required settings are present. If configuring a new deployment, keep SIGNUPS_ENABLED false until ready; this repair defaults it to true for an existing deployment. Run `npx wrangler deploy` to create the new Worker, then:
   - `npx wrangler secret put RATE_SECRET` — use a random secret at least 32 characters.
   - `npx wrangler secret put ADMIN_EXPORT_KEY` — a **different** random secret at least 32 characters. Keep it private and safe.
   - `npx wrangler secret put CONTACT_EMAIL` — business/contact email monitored by the legal account operator. It will be public on the privacy page. Choose a business address, not a personal address.
   - In wrangler.jsonc set the BRAND variable to the name you want shown; default is Sourced Haul. Set SIGNUPS_ENABLED to "true" when ready.
   - Run `npx wrangler deploy` again.
4. Open your exact workers.dev URL with /waitlist. Test it on your phone and private browser. Join using a disposable *authorized test email you control*, check /waitlist/admin with the admin export key, confirm exactly one row, try a duplicate, use the private removal link, then export again to confirm deletion. Test no consent and invalid email; confirm the privacy page shows correct contact. Email verification is separate from web signup; see the email configuration below.
5. Use the workers.dev URL for waitlist promotion immediately if necessary, no new domain purchase.

## Reuse the old domain for the new business
The owner specified that the old site is being replaced. Verify the exact registered hostname before routing (previously typed sourcedhual.com). Back up the old source, existing bindings and routes first. Deploy the new seller-platform Worker to workers.dev, configure secrets, and verify signup/export/removal before changing the root domain. Then use the Cloudflare zone's Domains & Routes configuration to connect the verified hostname to the new Worker at the root. Do not delete the old Worker or database; keep them available for rollback. If the hostname already uses a Custom Domain or route, verify and intentionally switch the mapping. The root and /waitlist both serve the waitlist today.

When the full app launches, the replacement package targets the SAME seller-platform Worker and D1, retaining /waitlist, /waitlist/admin and removal links. Product images will use separate R2 object storage; passwords and authentication use Supabase Auth, never D1 plaintext. No second D1 database is needed.

## Owner workflow
- The public signup list is not visible. Visit /waitlist/admin and enter your admin export key to download a CSV privately. No email or unsubscribe token is in the public page or CSV.
- Only opt-in records are stored, with duplicate detection and daily per-source-IP hashed rate counters (cron removes expired counters). This is basic anti-abuse, not a guarantee against bot traffic; check abnormal traffic. Only subscribers with a populated confirmed_at_utc value have verified their email ownership; don't import the entire list blindly into a bulk marketing campaign. If sending launch updates, first use a reputable opt-in/double-confirmation workflow, honor removal requests, identify the business and include an unsubscribe mechanism. Never purchase or upload unrelated contact lists. Lawful email sending and account setup are the legal owner's responsibility.
- A newly created signup shows a private removal link; GET validates it and displays a confirmation button; POST deletes the entry and delivery record, verifies deletion and explicitly reports success. Duplicate signups cannot replace the original removal token; use the original link or monitored operator email. The privacy page describes the data collected, purpose and planned deletion within 90 days of launch decision. The operator must actually remove records no longer needed and handle lawful requests, including exported copies.
- If the waitlist grows, review Cloudflare usage and consider an owner-approved spam prevention flow. Don't turn on automatic paid resource upgrades.
- Optional campaign attribution: append ?utm_source=instagram, ?utm_source=tiktok, ?utm_source=youtube, or ?utm_source=facebook to the verified public /waitlist URL. CSV includes source.

## Test results
Both Node integration suites passed using actual SQLite schema and SQL, including consent required, signup persistence, duplicates, fake bot form, private CSV export, removal confirmation and deletion, request-origin guard, disabled/configuration guard, source sanitation, rate limit, CSV injection escaping. Real Cloudflare account and public domain have not been deployed or verified by the assistant. The included Worker file is plain ES module JavaScript; no additional runtime package.

Browser QA: local waitlist rendered, submitted a fictional test signup and verified confirmation, then removed it through the private removal link. Corrected browser form referrer policy and rechecked successfully.

## Fix an existing deployment (preserve all database rows)
The Worker name is seller-platform and its DB ID is already configured. If deploying by editing the Cloudflare dashboard rather than using Wrangler, ensure Settings > Bindings has a D1 database binding named **DB** to seller-platform. In the D1 Console run the three versioned SQL migration files in order once (all CREATE IF NOT EXISTS; no reset), or in the project directory use:
```sh
npx wrangler d1 migrations apply seller-platform --remote
npx wrangler deploy
```
Do not delete any tables. If deploying through Wrangler, do not overwrite a live contact email or secrets; ensure SIGNUPS_ENABLED is true. Open the deployed site's **/waitlist/health**. It must show ready:true, storage:ready, signups:enabled. If it shows storage:not_ready, check the DB binding or missing migration. If signups:not_configured, check SIGNUPS_ENABLED, RATE_SECRET (32+ random characters) and CONTACT_EMAIL. Health reveals no keys or emails. Stop publishing ads until a real signup and deletion test succeeds.

## Automatic confirmation emails (Resend)
Cloudflare's free Email Sending only sends to verified recipients; use Resend's free transactional API for arbitrary opt-in users (currently 100/day, 3,000/month). The legal business account owner must create/configure the Resend account and check the provider's latest terms and quotas. No paid plan needed for the initial waitlist.
1. In https://resend.com/domains, add and verify a sending domain you actually own, preferably a subdomain such as updates.YOUR-EXACT-DOMAIN. Add the exact SPF/DKIM records provided by Resend in Cloudflare DNS; do not change unrelated MX or DNS records. Wait for Verified.
2. In https://resend.com/api-keys create a sending-only key restricted to that domain. Add to the Worker directly as a Secret named RESEND_API_KEY; do not paste the key in chats/source or put it in client code.
3. Set Worker variables EMAIL_FROM to a verified sender address such as hello@updates.YOUR-EXACT-DOMAIN, PUBLIC_BASE_URL to the correct live HTTPS waitlist origin (no path), and EMAIL_ENABLED to true. Make CONTACT_EMAIL a monitored business email; the confirmation email replies go there. Set SIGNUPS_ENABLED to true after verification.
4. Deploy. /waitlist/health should now report email:configured (this means settings present, not delivery proven). Join with an email you own, verify the web confirmation and email delivery, click the email confirmation link and the confirm button, check /waitlist/admin dashboard, then test the unsubscribe/removal link. Confirm D1 records disappear.
5. Emails send automatically only for a new opt-in, or a limited retry after a failed attempt; duplicate successful signups don't send more emails. The application has conservative global attempt caps below the provider free allowance (90/day, 2,800/month). A delivery failure never claims email sent and never discards a saved signup. Dashboard reports provider acceptance, not inbox receipt. Only confirmed addresses should receive the eventual launch announcement. Send launch updates separately via an approved unsubscribe-aware campaign; no launch announcement is being sent now.
6. Before going public use the account owner-approved privacy policy, sender identity, and unsubscribe process. Existing signups remain intact. Existing unconfirmed subscribers can rejoin to get a confirmation link once email is enabled.

Email API reference: https://resend.com/docs/api-reference/emails/send-email
