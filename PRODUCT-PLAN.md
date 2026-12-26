# Sourced Haul — product strategy

Audience: independent resellers, small inventory sellers and vendors who already arrange sales through messages, local markets, or direct contact.

Promise: turn product photos into a shareable listing, then share one attractive storefront URL instead of sending individual prices and photos. Not a Shopify clone: no payment processing for buyer purchases, no custom domains, no shipping or marketplace complexity.

Differentiators: quick passwordless sign-in, mobile photo upload, multiple photos and selectable listing thumbnails, one tap sold status, unique editable URL, independently saved theme/accent/layout/typography/shape, no buyer account, private drafts, store publication control, and the seller chooses the contact method.

Stack: existing Cloudflare Worker, shared D1, existing Resend sender, Stripe Plus and Pro billing, optional Cloudflare for SaaS (Pro-only custom domain). D1 photo storage starts capped at 300 MiB; evaluate optional R2 when actual usage justifies it. Free includes three products; Plus $9.99/month uses the working cap of 100 and Pro $19.99/month uses the working cap of 300 (configurable). Both active paid tiers can remove public Sourced Haul branding. Billing remains disabled until setup and verified tests. Track actual AI usage, delivery limits and storage before expanding. No paid provider upgrades or live billing without account-owner approval.

Launch measurement: waitlist signups, sign-in completion, first published catalog, number of products per store, storefront opens, 7-day retention, and voluntary paid conversion once billing is tested. Prioritize real resellers and show the time-saving workflow rather than broad AI claims.
