# Restaurant email removal validation

## Local checks — passed

- `npm ci --include=dev`: zero reported vulnerabilities.
- `npm run typecheck`: frontend TypeScript.
- `npm run check:edge`: both payment entrypoints.
- `npm test`: database/RLS suite, 9 Edge Function tests, 7 password-Auth tests.
- `npm run test:hosting`: production Vite build and 2 hosting-layout checks.
- `git diff --check`: clean.

Database regression applies historical migrations before 007, then checks removed notification triggers/claim RPC, unchanged historical queue count after new orders/bookings/messages/identity updates, preserved payment capture/idempotency and customer identity email synchronization. Edge tests retain forged-payment, amount/currency/order binding, captured-state, webhook HMAC, authentication, CORS and rate-limit coverage. Worker/provider tests are retired with their implementation.

## Hosted verification — passed metadata checks

Project `jqaxfarrjchibzlaaaor`:
- Notification triggers: 0; worker RPC removed.
- Application email retry jobs: 0; its Vault entries: 0.
- Payment capture SQL contains no queue writes.
- Function Secrets contain only managed Supabase settings; all four notification settings removed.
- Only payments and razorpay-webhook remain, both ACTIVE version 7, with email-free implementations.

The connector accepts a single source body: payment deployment uses a bundled shared-source implementation; webhook deployment is a standalone equivalent of the signed captured-payment path. Local tests exercise repository source, not the deployed HTTP service.

No live payment, Auth account, booking, message or email was generated during removal checks. Hosted UI, real Auth confirmation/reset delivery and Razorpay test-mode end-to-end behavior are not certified by these checks. Frontend changes still require the normal hosting deployment. Private historical queue schema/data remain intentionally; runtime delivery and triggers do not.
