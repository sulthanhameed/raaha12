# Live setup status — restaurant email removal

Authorized Supabase project: `jqaxfarrjchibzlaaaor`.

## Completed

- Deleted all four restaurant notification secrets: API key, sender, recipient and worker credential.
- Deleted the email-worker Edge Function.
- Unscheduled the application's email-retry Cron job and deleted its two Vault entries. Other jobs and managed runtime secrets were not changed.
- Applied forward migration 007 (`raaha_remove_email_notifications`): removed order, reservation, Auth-signup and customer-message notification triggers, removed the claim-worker RPC, and replaced payment capture with an email-free transaction.
- Updated both payment Edge Functions to email-free implementations (ACTIVE, version 7).
- Removed frontend email-queue display and provider setup instructions. Frontend changes require normal hosting deployment.

## Preserved

Orders, bookings, messages, staff replies, customer identity emails, password Auth, explicit admin membership, payment verification and historical private queue records. Supabase Auth confirmation/password-reset delivery settings were not changed. Shared database extensions were left installed to avoid affecting unrelated uses.

Deleting a saved API key is not revocation at its provider. Revoke the previously shared key in the provider account.

## Remaining launch checks

Verify final hosted frontend deployment, Auth redirect URLs/password-reset delivery, exact allowed origins, staff provisioning, Storage uploads and Razorpay test-mode checkout/webhook replay. Local tests do not certify real payments or email delivery.

## Signup confirmation removal

Hosted Auth now returns `mailer_autoconfirm=true`: new accounts no longer require email confirmation. Email/password signup remains enabled. The update targeted only this setting; password-reset delivery, redirect URLs, staff membership and business records were not modified. Existing unconfirmed accounts were not bulk-updated. Frontend confirmation instructions are removed and local config matches the hosted policy. With this policy, email addresses are not proof of mailbox ownership. No live signup or reset email was generated for testing.
