# Wak Man Catering improvement plan

**15 December 2026 · Draft for planning · Baseline [2dfe68b](https://github.com/farisnaim/WakMan-Catering/commit/2dfe68b4896272cc6cc354627bee170c214a3e22)**

[Live website](https://wakmancatering.vercel.app/) · [Repository](https://github.com/farisnaim/WakMan-Catering) · [Package and margin notes](perancangan-pakej-dan-margin.md)

## Executive summary

Protect customer records first. Then make it easy for someone on a phone to choose a package, estimate the cost and submit an enquiry that staff can turn into a quotation without retyping it. Once the booking is confirmed, use the same event record to coordinate payments, kitchen preparation, staff and actual costs.

Keep Next.js, Supabase, GitHub and Vercel. Preserve the navy and gold identity, Malay customer interface, WhatsApp contact, DuitNow QR, printable documents, existing order history, calendar, board and notification integrations.

**Recommended first release** covers access controls, the customer portal, mobile navigation and the invoice search form. Release the calculator and booking workflow after pricing and confirmation rules are agreed.

This document proposes work. Checkboxes are open until someone records evidence that the release meets the acceptance checks.

## 1. Evidence and limits

The review covered the public homepage, menu, customer portal, testimonials and recruitment pages at 320, 390, 768, 1024 and 1280 CSS pixels. The local source revision matched GitHub main. The review did not include authenticated production screens, live database policies, real customer searches, payment submissions or a controlled performance benchmark.

| Finding | Evidence | Consequence | Phase |
|---|---|---|---|
| Portal phone field was about 106 px wide at 320 px and clipped the example | Live [portal](https://wakmancatering.vercel.app/portal-pelanggan) | Customers cannot easily check their entry | 2 |
| At 768 px the header showed wrapped links without the contact action or mobile menu | Live header and [navigation source](../components/Navbar.tsx) | WhatsApp is harder to reach | 2 |
| No page-wide overflow appeared on the five public pages at tested widths | Live browser | Preserve this during changes | 2 |
| Homepage advertised A, B and C, while the menu showed one package | Live [home](https://wakmancatering.vercel.app/) and [menu](https://wakmancatering.vercel.app/menu) | Customers may expect unavailable choices | 3 |
| Booking link supplied the package name only | Live WhatsApp link inspected without sending | Staff must request the date, location and guest count | 4 |
| Autoplay video asset measured 62,582,732 bytes | Live file size and [homepage source](../app/(public)/page.tsx) | Potential mobile data cost. Actual bytes transferred per visit were not measured | 2 |
| Admin screen remembers access in browser session storage | [PinGate](../components/PinGate.tsx) | Verify independent server and database enforcement | 1 |
| Customer search uses a partial phone match | [Portal source](../app/(public)/portal-pelanggan/page.tsx) | Review identity checks before showing private records | 1 |
| Orders and customers are fetched separately and joined in the browser | [Order list](../app/(admin)/orders/page.tsx) | Lists may slow down or omit records at larger volumes | 2 |
| Calendar toolbar, scrolling tables and stacked board columns may be awkward on phones | [Calendar](../components/CalendarClient.tsx), [invoices](../app/(admin)/invoices/page.tsx), [board](../components/KanbanBoard.tsx) | Verify in staging before redesigning | 2 |

The access findings identify controls to verify. The review did not establish that private records were exposed.

## 2. Decisions before implementation

| Decision | Recommended starting point | Decision owner |
|---|---|---|
| Which package minimum applies? | Keep the published Kasih Sayang WM minimum of 50. The planning draft describes Asas at 75. Confirm whether these are different offers before changing either | Owner |
| What counts as confirmed? | Staff approve capacity and verify the required deposit or record an authorised exception | Owner |
| How long is a quotation valid? | Store an explicit expiry date on every quotation. Agree a default before enabling reminders | Sales |
| How are delivery, add-ons and discounts priced? | Use configurable rules. Mark unknown charges as pending and exclude them from any claimed final total | Sales |
| How should customers prove identity? | Choose a verified one-time code or expiring private link delivered through a verified channel | Owner and developer |
| What limits daily capacity? | Set guest, time slot, crew, equipment and vehicle limits using actual operating history | Operations |
| What information may staff see? | Limit staff to assigned events and necessary contact details. Restrict costs and margins to approved roles | Owner |
| Which areas are served? | Publish only confirmed towns, service boundaries and delivery conditions | Owner |

## 3. Roadmap

Effort estimates are provisional developer working days. They exclude waiting for business decisions, third-party account setup, photography and data reconciliation. Re-estimate after inspecting the database schema and staging environment.

| Phase | Deliverable | Priority | Effort | Depends on |
|---|---|---|---|---|
| 1 | Access controls and customer privacy | Critical | 3–7 days | Staging, test identities and policy inventory |
| 2 | Responsive layouts, accessibility and performance | High | 2–4 days | Admin test access for internal screens |
| 3 | Homepage, catalogue and calculator | High | 3–5 days | Approved packages and charges |
| 4 | Enquiries, quotations and capacity | High | 5–10 days | Phases 1 and 3 |
| 5 | Payments, costing and dashboard | High | 5–10 days | Stable event and invoice identifiers |
| 6 | Staff availability and assignments | Medium | 4–7 days | Roles and confirmed events |
| 7 | Kitchen, inventory and event operations | Medium | 7–14 days | Recipes, assignments and equipment records |
| 8 | Reminders, marketing and measurement | Medium | 5–10 days | Reliable statuses and contact preferences |

## 4. Phase 1 — Protect customer and business records

### Implementation

- [ ] Inventory existing authentication, API permissions, Supabase grants, row-level policies and storage access. Document who can read, create, change and remove each record type.
- [ ] Give each operator an individual account. Validate identity and role on the server for protected pages, mutations and document downloads. Include sign-out, expiry, recovery and account revocation.
- [ ] Restrict private records through database policies. Keep privileged credentials server-side. Separate public package and approved review data from private customer and applicant information.
- [ ] Normalise Malaysian phone formats consistently. Require verified identity before listing invoices. Use an exact lookup, generic responses and rate limits.
- [ ] Review existing invoice and quotation links. Provide a verified way to reissue links before retiring older links. Keep private documents out of public indexing and shared caches.
- [ ] Record payment changes, role changes and document access with actor and time. Avoid logging full phone numbers, addresses, access tokens or private message bodies.

### Proposed permission model

| Resource | Owner | Admin | Event staff | Customer |
|---|---|---|---|---|
| Public packages | Manage | Manage | View | View |
| Customer details | Manage | Manage | Assigned minimum | Own only |
| Orders and events | Manage | Manage | Assigned tasks | Own status |
| Quotes, invoices and receipts | Manage | Manage | None | Own documents |
| Costs and margins | Manage | By permission | None | None |
| Assignments and allowances | Manage | By permission | Own only | None |
| Roles and business settings | Manage | None by default | None | None |

### Release checks

- [ ] In staging, use two synthetic customers and verify that each sees only their own documents. Expired links offer a recovery route.
- [ ] Signed-out and revoked accounts cannot read private records or change bookings. Staff cannot view profit reports.
- [ ] Public menus, recruitment and approved reviews still work without signing in.
- [ ] Verify owner recovery and backup restoration before changing production access.

References include [Next.js authentication](https://nextjs.org/docs/app/guides/authentication) and [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## 5. Phase 2 — Make the app comfortable on phones

| Area | Change | Acceptance check |
|---|---|---|
| Header | Use the drawer below 1024 px. Keep WhatsApp visible or one tap away | At 768 and 1023 px the contact action remains available. Menu closes on Escape and returns focus |
| Portal | Stack a full-width telephone input above **Cari Invois** on narrow screens. Use a visible label, telephone keyboard and inline feedback | At 320 px the example and a complete phone number are readable |
| Homepage | Shorten the heading and show real food photography alongside the main action | At 390 × 760 the first screen shows a clear route to packages |
| Menu | Keep price, unit and minimum legible. Add accessible gallery controls and an image fallback | Long package names and missing images do not cover actions |
| Calendar | Offer a date-ordered agenda on phones and retain month view on desktop | Staff can find tomorrow’s events without sideways page scrolling |
| Board | Use status tabs with counts and a move action alongside dragging | Staff can update an order using touch or keyboard |
| Documents | Show mobile line items as cards while retaining print tables | Long descriptions, totals, QR and payment terms are fully readable on screen and in A4 print |
| Forms | Split long forms into logical steps, preserve input on error and prevent repeat submission | A failed save can be retried without retyping or duplicating records |

### Performance and accessibility

- [ ] Replace the large autoplay asset with an optimised poster and on-demand playback. Aim for a 5–10 MB short preview if a preview is needed. Preserve the original outside the deployment before replacement.
- [ ] Resize menu photos, reserve image dimensions and load below-the-fold media on demand. Respect reduced-motion preferences.
- [ ] Paginate orders on the server, query only needed fields, filter before pagination and load full quotations on demand. Check query plans before adding indexes.
- [ ] Check keyboard navigation, focus visibility, contrast, accessible names, text enlargement and readable error messages. Aim for 44 px touch targets.
- [ ] Record before-and-after network transfers and loading times under the same mobile connection profile. Verify no full video request before playback and compare list response times on representative data.

## 6. Phase 3 — Help visitors choose a package

### Homepage content order

1. Lead with a real dish or event photograph and a short headline such as **Hidangan Istimewa Untuk Majlis Anda**.
2. Show the current starting price, minimum guests and confirmed service areas. Use **Lihat Pakej** and **WhatsApp Kami** until date enquiries are available.
3. Feature available packages, then an event gallery, approved testimonials, frequently asked questions and contact options.
4. Keep recruitment available in navigation and the footer. Give customers a separate route to **Semak Invois**.

### Catalogue and estimate

- [ ] Use the same published records for homepage, menu and calculator. Hide comparison when fewer than two packages are active.
- [ ] Show inclusions, exclusions, minimum quantity, menu alternatives, applicable charges and the meaning of any asterisk.
- [ ] Allow configurable add-ons such as satay, drinks, buffet equipment and extra servers. Distinguish per-person, per-unit and fixed charges.
- [ ] Recalculate when guest count or add-ons change. Clearly label **Anggaran Harga** and provide **Minta Sebut Harga**. Validate all pricing again on the server.

| Example estimate | Calculation | Amount |
|---|---|---:|
| Kasih Sayang WM | 300 × RM12.90 | RM3,870.00 |
| Illustrative delivery | Fixed | RM100.00 |
| Illustrative extras | Fixed | RM150.00 |
| **Estimated total** | | **RM4,120.00** |

**Release checks** — For the current 50-person minimum, 49 guests produces a clear message and 50 guests produces RM645.00 before extras. Unknown delivery cost appears as pending. If a price changes during checkout, customers can review the revised amount before proceeding.

## 7. Phase 4 — Turn enquiries into confirmed bookings

### Customer journey

Choose a package → enter date, serving time, location and guest count → choose extras → review estimate → provide contact details → submit enquiry → receive reference → review quotation → confirm terms → provide deposit → receive confirmation.

Ask for event type, dietary requirements and special requests where relevant. Make budget optional. Collect only details required at the current step. Preserve a direct WhatsApp route for customers who need help.

### Staff workflow

| Stage | Staff action | System behaviour |
|---|---|---|
| New enquiry | Review request and contact details | Create one reference and notify staff once |
| Availability review | Check overlapping events, travel, setup, kitchen load and crew | Show capacity warnings and available alternatives |
| Quotation sent | Review line items, expiry and terms | Save a versioned snapshot with agreed prices |
| Awaiting deposit | Record acceptance and required payment | Display the applicable reservation and expiry policy |
| Confirmed | Verify deposit or authorised exception | Recheck capacity in the same transaction and reserve resources |
| Completed | Reconcile payments, costs and returns | Retain event history and flag outstanding balances |
| Cancelled or expired | Record reason and any refund decision | Release reservations and stop obsolete reminders |

Keep payment status separate from event status. An event can be complete while a balance remains due. Map existing database statuses to this proposed workflow before migration.

### Suggested WhatsApp text

> Assalamualaikum Wak Man Catering. Saya ingin menyemak ketersediaan untuk majlis pada [tarikh], [masa] di [kawasan] bagi [pax] tetamu. Saya berminat dengan [pakej]. Rujukan saya [rujukan].

### Release checks

- [ ] Double submissions create one enquiry. Failed notifications leave the enquiry available for follow-up.
- [ ] Two staff members cannot reserve the last available capacity twice. A pending enquiry alone never promises availability.
- [ ] Changing catalogue prices leaves prior quotation versions intact. Customers can identify the current version and expiry.
- [ ] Staff can convert an enquiry into an order, quotation and invoice without re-entering customer details.

## 8. Phase 5 — Track payments and event profitability

### Payment ledger

Record invoice, amount, date, method, reference, verification status, operator and receipt for each payment. Retain DuitNow instructions. A QR scan or uploaded screenshot alone does not confirm payment. Record reversals and refunds as linked entries.

| Illustrative payment | Received | Balance on RM6,450 |
|---|---:|---:|
| Deposit | RM500 | RM5,950 |
| Second payment | RM2,000 | RM3,950 |
| Final payment | RM3,950 | RM0 |

Use integer sen or fixed-precision decimals. Calculate balances from confirmed entries. Display overpayments separately. Reconcile existing deposit fields against invoices before importing opening balances to avoid counting the same payment twice.

### Costing example

| Hypothetical 500-person event | Amount |
|---|---:|
| Sales at RM12.90 per guest | RM6,450 |
| Ingredients | RM2,500 |
| Kitchen labour | RM500 |
| Service staff | RM600 |
| Transport | RM250 |
| Equipment | RM200 |
| Packaging | RM150 |
| Other direct costs | RM100 |
| **Total direct costs** | **RM4,300** |
| **Contribution before overheads** | **RM2,150** |
| **Contribution margin** | **33.33%** |

Compare estimated and actual costs. Contribution equals sales less direct costs. Divide contribution by sales to calculate the margin, leaving it undefined for zero sales. Report net profit only after accounting for applicable overheads and other expenses.

- [ ] Configure recipe costs, labour, wastage, fixed event charges and target margins. Warn when a discount pushes the estimate below the approved margin.
- [ ] Put overdue balances, missing deposits, expiring quotations, staffing gaps and upcoming events above charts on the dashboard.
- [ ] Separate booked value, invoiced value and cash collected. Show the date basis for each metric and allow staff to open the records behind it.
- [ ] Test partial payments, duplicate references, refunds, overpayments and cancellations. Match migrated balances to the pre-migration report before release.

## 9. Phase 6 — Schedule pramusaji

Extend recruitment with staff profiles, availability, assignments, attendance and allowances. Restrict applicant details and pay information to authorised users.

- [ ] Link approved applicants to staff profiles without copying unnecessary application data.
- [ ] Set required crew by event and service type. Track invited, accepted, declined and checked-in counts.
- [ ] Flag overlapping shifts and allow travel buffers. Send an assignment summary only after staff approval.
- [ ] Record check-in, check-out, approved adjustments, allowance and payment status. Feed approved labour costs into event costing once.
- [ ] Give each staff member a mobile view of their own schedule, meeting point and supervisor contact.

**Release check** — A job requiring 10 staff with 7 acceptances shows a shortage of 3. A declined assignment becomes available for replacement. Staff cannot see another worker’s pay.

## 10. Phase 7 — Run the kitchen and event

| When | Checklist |
|---|---|
| Before the event | Confirm guest count, menu, dietary requests, location, deposit, crew, vehicle and setup time |
| Purchasing | Scale approved recipes by portions and yield, apply configured wastage, subtract available stock and round to purchase units |
| Dispatch | Check prepared dishes, equipment, utensils, drinks, delivery route and assigned driver |
| At the venue | Confirm arrival, buffet setup, service start and named person responsible |
| After service | Check equipment returns, leftover stock, actual costs, balances and feedback follow-up |

Assign every task an owner, due time and status. Let staff record shortages, damage and substitutions. Track stock movements and equipment reservations separately.

**Release checks** — Validate recipe scaling with the kitchen lead. Changing the guest count updates outstanding requirements without duplicating completed purchases. Cancelled events release reserved equipment. Shared inventory cannot be allocated twice.

## 11. Phase 8 — Reminders, marketing and measurement

### Proposed reminder schedule

| Trigger | Recipient | Action |
|---|---|---|
| New enquiry | Sales | Telegram or internal notification |
| Three days after an unanswered quote | Sales | Prepare a WhatsApp follow-up |
| Verified payment | Customer | Issue receipt with balance |
| 14 days before event | Sales | Confirm menu and event details |
| 7 days before event | Operations | Confirm final pax and staffing |
| 3 days before event | Kitchen | Review purchases and shortages |
| 1 day before event | Assigned crew | Confirm meeting time and location |
| After completion | Sales | Review balance, then request feedback where appropriate |

Start with staff-reviewed messages. Make timings configurable in Asia/Kuala_Lumpur. Skip irrelevant reminders for short-notice events. Reschedule on date changes, suppress cancelled jobs and prevent duplicate sends during retries. Review the [existing reminder route](../app/api/cron/remind-events/route.ts) before adding schedules.

### Discoverability and trust

- [ ] Give public pages distinct Malay titles, descriptions and WhatsApp sharing previews. Generate a sitemap for public content only.
- [ ] Publish genuine service areas, verified business details, event photography with permission and approved reviews. Add useful event-specific pages where content is available.
- [ ] Answer common questions about minimum pax, delivery, package changes, payment timing, cancellation and venue requirements.
- [ ] Keep private documents and admin pages out of search results. Enforce access separately.

### Measures to review monthly

| Measure | Definition | Decision it supports |
|---|---|---|
| Enquiry conversion | Submitted enquiries divided by eligible menu visits | Improve package presentation |
| Quotation acceptance | Accepted quotes divided by issued quotes in the same cohort | Review pricing and follow-up |
| First response time | Median time from enquiry to first staff response | Adjust staffing |
| Outstanding balance | Sum of unpaid balances on active invoices | Prioritise collections |
| Contribution per event | Sales less actual direct costs for completed events | Review package margins |
| Staffing readiness | Confirmed events with sufficient accepted staff divided by upcoming confirmed events | Recruit or reassign staff |

Record a baseline before setting targets. Keep names, phone numbers, addresses and document links out of analytics. Track a WhatsApp click separately from a completed booking.

## 12. Data and migration plan

These are proposed logical records. Inspect the live schema and reuse suitable existing tables before creating migrations.

| Area | Proposed records or extensions | Integrity rule |
|---|---|---|
| Identity | Accounts, roles, customer links, activity history | Check permissions for each protected action |
| Catalogue | Packages, options, price versions and availability | Historical quotes retain their original prices |
| Sales | Enquiries, orders, quote versions and reservations | One submission reference per request |
| Finance | Invoices, payments, reversals, receipts and event costs | Trace every adjustment to an original entry |
| Staffing | Staff, shifts, attendance and allowances | Prevent conflicting confirmed assignments |
| Operations | Recipes, stock movements, equipment and tasks | Track units, quantities and responsible staff |
| Notifications | Scheduled actions, delivery attempts and preferences | One delivery per intended event and reminder |

1. Export schema and make a restorable backup. Record row counts and invoice balances.
2. Apply additive migrations in staging with synthetic or appropriately sanitised data.
3. Map historical statuses, phone formats and deposits. Flag ambiguous matches for human review.
4. Run migration twice in staging to check that retries do not duplicate records.
5. Compare counts, document totals and outstanding balances. Resolve discrepancies before switching reads.
6. Keep legacy fields available during transition. Retire them only after reconciliation and a successful recovery rehearsal.

## 13. Testing and release checklist

### Before each release

- [ ] Read the relevant installed Next.js guidance in `node_modules/next/dist/docs/` before code changes.
- [ ] Capture the Git revision and existing local changes. Keep unrelated changes out of the release.
- [ ] Run `npm run lint` and `npm run build`. Add automated tests for calculations, permissions, state transitions and duplicate submissions.
- [ ] Check 320, 390, 768, 1023, 1024 and 1280 px widths, landscape orientation, keyboard use and text enlargement. Include real Android Chrome and iPhone Safari where available.
- [ ] Test empty, loading, offline, error and retry states. Check long Malay names and addresses, large prices and multiple invoice pages.
- [ ] Exercise the complete synthetic journey from enquiry to receipt in staging. Redirect outbound messages to test recipients.
- [ ] Verify existing quotation links, invoice printing, QR visibility, menu uploads, recruitment and reminders.
- [ ] Record test results, unresolved issues, migration version and rollback owner before production approval.

### After release

- [ ] Check the production homepage, catalogue, portal and authorised admin sign-in. Confirm the expected Git revision deployed.
- [ ] Monitor failed searches, booking errors, notification retries and balance discrepancies. Never use real customer records as test fixtures.
- [ ] If private data becomes visible to the wrong role, stop the affected feature immediately. If balances diverge or duplicate orders appear, pause affected writes and reconcile before resuming.
- [ ] Roll back the application to the last compatible deployment when needed. Preserve new transactions and use a reviewed database recovery plan for schema or data issues.

## 14. First delivery milestone

| Order | Deliverable | Evidence required |
|---|---|---|
| 1 | Staging and recovery | Restored backup, synthetic accounts and permission matrix |
| 2 | Admin and portal access | Passing role and document isolation checks |
| 3 | Header and invoice input | Before-and-after screenshots at 320, 390, 768 and 1024 px |
| 4 | Homepage copy and media | Published package matches the menu and initial video transfer is reduced |
| 5 | Release review | Build, lint, regression results and rollback procedure |

After this milestone, use the approved package rules to deliver one complete calculator-to-quotation journey before expanding to staffing, inventory and automation.
