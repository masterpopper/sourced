# Sourced Haul waitlist — production update for your existing Worker

Use the existing Cloudflare Worker **sourced** and existing D1 database **seller-platform**. The D1 ID is already set in wrangler.jsonc. Do not create a second Worker or database or delete any tables.

## Three things to do

1. In Resend, verify the sending domain `updates.sourcedhaul.com` by adding the exact DNS records Resend displays in Cloudflare. Use DNS-only for CNAME records. No paid plan is required for the initial waitlist.
2. In Cloudflare Worker **sourced**, Settings → Variables and Secrets, create a **Secret** named `RESEND_API_KEY` using your Resend sending-only key. Never paste the key into chat, source code or client-side JS. If you want the private dashboard, keep your existing `ADMIN_EXPORT_KEY` (a random private password at least 32 characters). An optional monitored `CONTACT_EMAIL` is recommended.
3. Ensure Cloudflare Worker **sourced** has the D1 binding named `DB` targeting **seller-platform**. Apply the SQL files in migrations (all CREATE IF NOT EXISTS, no destructive changes). If upgrading, the new file is 0003_waitlist_email.sql. Then deploy src/worker.mjs to the existing Worker. If using Wrangler instead, the config targets the same Worker; run `npx wrangler d1 migrations apply seller-platform --remote` followed by `npx wrangler deploy`.

The sender and website URL are built in: hello@updates.sourcedhaul.com and https://sourcedhaul.com. If your actual registered website or verified Resend domain differs, change EMAIL_FROM and PUBLIC_BASE_URL in the Worker configuration. Existing explicit EMAIL_ENABLED=false or SIGNUPS_ENABLED=false variables will disable the corresponding feature; remove them or set them true.

## Verify before advertising
- Open /waitlist/health on the real website. ready:true, storage:ready, email:configured means the necessary connection settings exist; it does not prove real email delivery.
- Submit your own authorized test email and confirm the page says you're on the waitlist. Open your inbox and confirm via the link and confirmation button.
- Open the private /waitlist/admin dashboard and confirm the count and email status, or check D1 for the entry. Then use the remove link, click the confirmation button, and verify the entry disappears.
- Only send release notices to confirmed opt-in addresses. In CSV, confirmed_at_utc must be populated. Send launch updates separately as an approved, unsubscribe-aware campaign. No fake counts, paid ads, or bulk unsolicited emails.

Resend free transactional sending currently allows 100 emails/day and 3,000/month; the Worker caps email attempts conservatively below that. Actual paid plans remain off. New opt-ins are saved before attempting email; on provider failure, it reports saved but email not sent. Duplicates do not send additional successful confirmations. Emails contain private confirmation and deletion links. D1 deletion is verified. No specific customer-facing pricing/tier promises have been set.
