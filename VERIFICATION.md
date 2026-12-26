# v1.8 verification

30 automated integration tests pass against isolated SQLite/D1-compatible SQL and mocked external providers. Tests cover older waitlist and catalog data, passwordless accounts, tenant isolation, independent styles, logo storage, 30-day sessions, Stripe webhooks and payment-mode checks, optional prices, thumbnail selection, 2/5/8 gallery limits, retained images on downgrade, photo cleanup and custom domain capacity, ownership routing and removal, sold-item hiding, private duplication and paid-account deletion.

JS syntax checked. The mobile browser test script is updated for two photos, selectable cover, optional price, back navigation, custom confirmation and responsive width. The cloud execution computer's Chromium executable is absent and the managed browser cannot reach its local test server; actual phone-browser execution is not verified. Please perform the short live phone test in README.

No live Stripe payments, Cloudflare custom hostname provisioning, database migrations or DNS changes were performed for this release on the user's computer. Upload/deploy after applying the two additive SQL migrations. Custom domain setup is required before that feature works. The app does not call AI.
