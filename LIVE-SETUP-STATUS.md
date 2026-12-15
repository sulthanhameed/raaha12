# Authorized live setup status

Project: **raaha12** (`jqaxfarrjchibzlaaaor`). Source branch is based on merged dashboard/messaging work. The existing target was inspected before writes. No other projects changed.

## Completed

- Local schema/function/type/build/hosting checks passed.
- Applied missing notification migration 005 (remote version `20261209151858`).
- Applied missing messaging migration 006 (remote version `20261209151917`).
- Updated all three Edge Functions from shared-source esbuild bundles; gateway verify_jwt=false with handler-level security, unchanged.
- Verified hosted messages RLS/grants and notification trigger presence using read-only SQL.

| Function | Reported version/status | SHA-256 of generated deployment source |
|---|---|---|
| payments | 2 / ACTIVE | `79348fc9656b0dbd75c973dc7665a5d1c95c6dc17214cd028cf0d1b082343ab1` |
| razorpay-webhook | 2 / ACTIVE | `b23e307958870c8acd2b5918948529bbceecb7c2a426c24861d46527411c5f8c` |
| send-order-emails | 2 / ACTIVE | `c032e21fd09e6448ded200a57af9a49bc9cc5d87102e6d380e2f3755fc16103a` |

Hashes identify the generated files prepared for connector deployment, not an independent download of hosted artifacts. Runtime behavior still needs end-to-end verification.

## Required from the owner

1. Provide the final Vercel website URL so frontend deployment and Auth/CORS configuration can be checked.
2. Sign in to the website with the intended owner's email. Explicitly confirm that account before admin provisioning. There were **zero admins** at the dashboard rollout check; no privileges were granted during deployment.
3. Add real provider credentials privately in Supabase Function Secrets: Razorpay test keys/webhook secret, Resend API key/verified MAIL_FROM and exact ALLOWED_ORIGINS. EMAIL_WORKER_SECRET is now configured; do not rotate it without also updating Vault. Do not share credentials in chat.
4. The worker secret, two Vault entries, Cron and pg_net are now configured. The one-minute raaha-order-email-retry job exists but is PAUSED. After provider credentials, delivery approval and queue review, enable only this job.
5. Complete authorized live Auth, customer/owner messaging, booking, payment test-mode and email delivery tests.

The staff notification recipient defaults to **sultham456@gmail.com**. This is not an admin privilege grant. Customer verification tokens remain customer-only. No real emails, payments, sample orders or customer messages were sent/created. The queue was empty at verification. Enabling scheduling later can send any notifications queued in the meantime.

See SUPABASE-PROJECT.md for the complete remote migration map. Do not rerun already applied migrations or use CLI db push before reconciling connector-assigned versions.


## Worker secret and paused schedule setup

On explicit request, generated a 256-bit random worker secret and stored it in Function Secrets and the matching Vault entry. No secret is saved in source files or shown in the written answer. Also set ORDER_NOTIFICATION_EMAIL to sultham456@gmail.com. Enabled pg_cron 1.6.4 and pg_net 0.20.4; existing Vault is 0.3.2. Created only the application's named schedule, atomically paused before commit. Verified both Vault entries are nonempty without returning their values. Other jobs were not changed.

HTTP probes via pg_net: request without worker header returned 401 Unauthorized email worker. Request using the Vault worker header passed authentication and reached a 500 configuration failure, consistent with absent RESEND_API_KEY/MAIL_FROM and the checked-in worker's pre-claim configuration check. These are authentication/configuration probes, NOT delivery tests. No messages were sent; the unsent queue was empty at setup. Missing Resend credentials/verified sender block delivery testing. Schedule remains active=false until configured and explicitly enabled. Pending future jobs can be sent upon activation; review the queue first.


## Subsequent Resend test-sender verification

The owner confirmed sultham456@gmail.com is the Resend account email and approved one test. RESEND_API_KEY was saved privately (never written into the repository). MAIL_FROM is now `Raaha Test <onboarding@resend.dev>`, a test-only sender restricted by Resend's test-domain rules; this does not establish ownership of a custom domain.

A temporary worker-secret-protected, fixed-recipient Edge Function sent one idempotent setup-test request to Resend. Supabase pg_net request 3 returned HTTP 200 with accepted=true, providerStatus=200 and email ID `01a27810-3e03-7870-8f9e-7b4783bbb6bf`. This confirms provider acceptance, not inbox delivery. The subject is “Raaha website — email connection test”. No order, booking, Auth account or outbox test record was created. The temporary test function was deleted after the response. The production outbox worker was not invoked, and the named Cron job remains active=false as verified after the test.

Ask the owner to confirm receipt (including spam folder) before any automatic schedule activation. A verified custom sending domain is required before unrestricted production use. The API key shared in chat should be rotated in Resend, then replaced privately in Supabase. Auth login-code delivery remains a separate configuration.
