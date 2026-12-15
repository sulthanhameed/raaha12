# Raaha owner guide: orders, bookings and messages

## One-time setup

The owner dashboard is at `https://YOUR_WEBSITE_DOMAIN/#/admin`. You can also open **Account → Open restaurant admin** after signing in.

An email address alone does not give admin rights. First sign in to the website using the owner's email. The Supabase project owner must then find that account in Authentication → Users and add its real user UUID to `public.admin_users`, following DEPLOYMENT.md. Never make all customers admins or place a service-role key in the browser. Repeat only for trusted staff.

Migrations 005/006 and version-2 functions are now deployed on `jqaxfarrjchibzlaaaor`; do not rerun the migrations there. The frontend hosting and owner sign-in/admin provisioning still need verification. Configure Auth email delivery separately from staff notification emails.

## View and manage orders

1. Sign in and open Restaurant admin → **orders**.
2. Press **Refresh** for new requests.
3. Open **View order items & customer** for dishes, quantity, customer contact, payment reference and notification delivery state.
4. Check payment status independently. A pending/new order is not proof of payment.
5. Set status to confirmed, preparing, ready, completed or cancelled as appropriate.
6. Customers see their updated status after pressing **Account → Refresh orders & table requests**.

Cancelling an order does not issue a Razorpay refund. Handle and reconcile refunds separately.

## View table booking requests

1. Open Restaurant admin → **reservations**.
2. Read the name, phone, date, time, number of guests and customer's message.
3. Confirm availability with restaurant staff before choosing **confirmed**. Alternatively choose cancelled/completed as needed.
4. Customers can see the request reference and status in Account. A pending request is not a guaranteed table.

## Read customer messages and reply

Customer: sign in → Account → **Message the restaurant** → type enquiry → **Send message**. Include the order/booking reference if relevant. Messages are general conversations with the restaurant, not automatically linked to an order.

Owner: Restaurant admin → **messages** → select customer conversation (email where available) → read messages → type response → **Send reply**.

Customer: return to Account → **Refresh messages** to read the restaurant response. Replies stay in the website; no automatic customer email is sent. Neither party receives live push notifications. Each view shows the latest 200 accessible messages; older conversations may require project-owner review in Supabase until pagination is implemented.

## What goes to sultham456@gmail.com?

When provider secrets and the scheduled email worker are configured: new orders, captured payments, booking requests, customer messages, signups and first email-verification events queue staff alerts. Staff replies remain in the website. Verification links/OTPs go only to the customer's own email address. Customer passwords and tokens are never included in staff alerts.

The Contact page's email link opens the visitor's email application addressed to this inbox. Those direct emails appear in your mailbox, not the website inbox. Calls and WhatsApp are separate channels.

## Troubleshooting

- **Admin access required:** check that the signed-in Auth user UUID is in admin_users. The inbox recipient is not automatically an admin.
- **Table/customer_messages missing:** apply the new migrations in order after reconciling existing migration history.
- **No new requests:** press Refresh; check the customer used the same Supabase project and completed submission.
- **No email:** use the website dashboard as the source of truth. Check verified Resend sender, API key, worker secret, scheduler and email_outbox errors. Do not paste private keys into chat.
- **Customer sees no reply:** customer must sign in with the same account and refresh messages.

The database/functions are deployed and metadata/security grants verified. Owner access, hosted frontend interaction and actual email delivery still need verification. No admin accounts or provider secrets were configured during the latest inspection.

## Dashboard layout

The dashboard opens on **Overview** with live database counts for pending orders, pending table requests, paid active orders and available dishes. Cards lead to the relevant management section. A recent-orders table shows the latest five orders.

Use the left navigation (compact grid on mobile) to open Orders, Table bookings, Customer inbox, Menu categories or Dishes & prices. Orders/bookings support status filtering; search checks the loaded records only. Search and management lists are limited to the latest 200 records, not full database-wide history. Overview counts use exact database counts rather than the loaded management list. Refresh to load new activity.


## Signing in with a password

Account now offers **Sign in** and **Create account** with email/password instead of email codes. Create a password of at least 8 characters and confirm it. New users may need to confirm their email once according to Supabase settings. Existing email-code users should choose **Forgot password?** using the same email address, then open the reset link in that same browser to choose a password. Your original user ID, orders, bookings and admin membership are preserved. Never send your password to staff or enter it in a customer message. Password-recovery delivery uses Supabase Auth email settings, not the staff-alert worker.
