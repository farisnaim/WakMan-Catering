# Wak Man Catering release notes

**Local implementation · 15 December 2026 · Production unchanged**

[Plan](wak-man-catering-improvement-plan.md) · [Database migration](../supabase/wm_upgrade.sql) · [Isolated tests](../tests/workflow.test.mjs)

## Release status

Do not switch production to this code before configuring and testing the new sign-in process. The old PIN no longer opens the admin interface. The public key alone cannot provision roles, configure SMS or install the database migration.

| Area | Implemented locally | Still to verify or complete |
|---|---|---|
| Access | Supabase operator login, password reset, verified phone lookup, API authentication and database policies | Owner recovery drill, storage policies, review actual grants and existing functions, access logs and finer owner versus admin permissions |
| Public experience | Responsive navigation and forms, home with live catalogue and review, click-to-play video, package comparisons and price estimator | Browser and device checks, keyboard and print checks, measured performance, actual service coverage |
| Sales | Enquiries with duplicate protection, admin conversion, quotation snapshots and expiry field, daily capacity reservation | Formal customer acceptance, expiry enforcement, historical status reconciliation, concurrent load test |
| Finance | Payment and refund records, receipt rows, monthly reporting and event costs | Reconcile legacy opening balances and verify accounting definitions, full expense and overhead reporting |
| Team | Shortlisted workers, assignments, crew replies, attendance and allowance states | Account provisioning, shift times, travel buffers, check-in and check-out timestamps |
| Operations | Tasks, due dates, recipe quantity calculator, equipment and stock reservations | Recipe library, purchase orders, returns, stock movement history and substitutions |
| Notifications | Dashboard follow-up list, WhatsApp handoff, existing daily reminder deduplication | Delivery retries by channel, customer preferences and expanded reminder schedule |
| Discovery | Public sitemap, page metadata and private document headers | Business-approved local content and conversion analytics |

## Customer access

- In **Pelanggan**, leave the portal email blank for guests or enter the customer's verified email address for portal access. Existing customers default to guests. Switching the email removes prior guest links.
- From **Tempahan** choose **Kongsi sebut harga**. From **Invois** choose **Kongsi invois** or **Kongsi resit**. Select **Sediakan pautan** and then copy it or open WhatsApp. No message is sent automatically.
- Email customers receive a portal URL and must verify the email linked to their profile. The portal displays their quotations, invoices and posted receipt entries.
- Each guest link opens one document without sign-in. Receipt links show confirmed ledger entries for one invoice. Anyone with the complete link can see that document for seven days. Reissuing or revoking a link invalidates the previous link of that kind immediately for future requests. Already printed or downloaded copies cannot be recalled.
- Guest tokens are carried in the URL fragment. The database stores only hashes. Do not log request bodies or include third-party scripts on the document page. Test link forwarding, unverified email denial, expiry and revocation before launch.

## Local test database

Run `npm run staging:local` with Node 24 and the ignored `.env.staging.local` containing WM_OWNER_EMAIL. The command maintains an isolated PGlite database in `.wm-staging/` with simulated Auth identities. It does not connect to Supabase, provide a hosted API, send emails or change the web app's current environment. The local app still points at the existing cloud project until separately configured. Do not use the live project for simulated writes. Never install tests/schema.sql on Supabase.

## Staging configuration

1. Use an isolated test project with synthetic records. Inventory existing grants, row policies, stored routines, storage buckets and triggers. No production backup was requested or taken.
2. Check IDs, enum values and monetary columns against the migration. In particular check orders, optional order_items, customers, invoices.balance_due, invoices.deposit_paid and menu_packages. The test fixture uses simplified tables. Assign a unique portal email only after confirming the customer address. Customers with a blank portal email are guests.
3. Review the SQL for existing policies and permissions before applying it to staging. The transaction changes table privileges. Verify untrusted roles cannot create objects in the public schema, review function execution grants and confirm the service role can write reminder run records. Test private file permissions separately.
4. Create a staging operator in Supabase Auth. Assign trusted app metadata `wm_role` with value `owner` or `admin` through an authorised admin channel. Verify both sign-in and recovery at `/dashboard`. Both roles currently have the same operational database permissions. Use separate identities for customers and crew.
5. For each test crew account set trusted app metadata `wm_worker` to the matching waiter application ID as a string. Verify the applicant is shortlisted. Check `/krew` shows only their own shifts.
6. Enable email/password sign-up and Confirm Email in Supabase Auth. Set minimum password length to 8 with no required character classes. This setting applies project-wide. Allow the exact /portal-pelanggan URL for email confirmation and password recovery and /dashboard for operator recovery. Use confirmation links in both email templates. Customers who previously used email codes can choose Lupa kata laluan to set their first password. Verify delivery and rate limits before rollout.
7. Set staging environment variables through the platform secret manager. Keep existing public Supabase URL and public key pointed at staging. Set server-only `SUPABASE_SERVICE_ROLE_KEY` for scheduled jobs and Telegram, `TELEGRAM_WEBHOOK_SECRET` matching Telegram's webhook secret token, and `CRON_SECRET`. Set the app URL, test mail, Telegram and push settings separately. Never put server keys in public variables or Git.
8. Run `npm ci`, `npm test`, `npm run lint` and `npm run build`. Use a preview with test recipients. Verify no outbound messages go to real customers.

## Acceptance walkthrough

- At 320, 390, 768, 1023, 1024 and 1280 px, check the logo, drawer, keyboard focus, contact action, package picture, calculator and email field. Confirm no video transfer before playback.
- With a synthetic RM12.90 package and minimum 50, verify 49 guests is rejected, 50 costs RM645 and 300 costs RM3,870 before extras. Change a price before submission and confirm the stale estimate is rejected.
- Submit an enquiry twice with the same reference. Convert it once from the dashboard. Check the initial quotation, save a revision, review the history and test a previous document link after email verification.
- Set capacity to one. Reserve a slot, reject a conflicting event, cancel the first event and reserve the second. Check both calendar and board. Existing processing records count towards event limits. Historical guest counts require backfill before relying on guest limits.
- Check the opening deposit once. Record a payment and partial refund. Confirm the invoice balance, receipt rows, dashboard, overpayment credit and printed A4 document. No bank transfer occurs through the ledger.
- Accept a synthetic shift, reject a same-day conflict, record attendance and allowance, verify it contributes to event costs once. Reserve stock, test insufficient stock and release on cancellation.
- Validate access with signed-out, customer A, customer B, worker, operator and revoked accounts. Verify document links, storage and API operations with the corresponding role. Test session expiry and recovery.
- Review delivery logs after a scheduled run. The daily claim suppresses a second run even after a partial delivery failure. Reconcile each channel before retrying.

## Rollout and recovery

Record the existing deployment, policy export, invoice balances and responsible operator. Release only after staging sign-off. Keep legacy data during migration. If a permissions or balance mismatch appears, pause affected writes, preserve new transactions and restore a compatible application and permission set. Reverting the app alone does not revert database grants. Do not reopen unauthenticated access to private records.
