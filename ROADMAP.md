# Mana Veduka roadmap

Local review gates each milestone. Start the next major milestone after the previous one is reviewed. Production publication requires separate explicit approval.

## Current assessment

- Working locally: customer demo authentication, profiles, location selection, bilingual browsing, wishlist, vendor discovery, packages, and simulated booking.
- Working publicly: the Netlify static browsing preview with the sample catalog.
- Working locally as a foundation: separate vendor and admin sign-in, protected account shells, and database-backed role enforcement.
- Working locally: vendor self-registration, draft and submission flow, audited admin decisions and approved listing discovery.
- Partial: vendor-day conflict checking, demo financial totals, and schema initialization. Vendor availability, confirmed payments and multi-role lifecycle tracking still require implementation.
- Upcoming: package and availability management for approved vendors, portfolio uploads, private document storage, operational reporting, reviews, real integrations and production hosting.

## Prioritized backlog

| Order | Milestone | Scope and acceptance check |
| --- | --- | --- |
| 1 | Branding | Integrate the approved assets and bilingual copy. Verify the existing customer flows locally and review the milestone. |
| 2 | Role-based access | Add explicit customer, vendor and admin identities or memberships, role and ownership checks, secure admin provisioning, rate limiting and additive migrations. Test role isolation, expired sessions and cross-account access. |
| 3 | Vendor onboarding | Add the partner entry point, draft and submission flow, review requests and initial admin approval. Publish only approved listings. |
| 4 | Vendor dashboard | Add real booking metrics, business profiles, packages, media, availability, booking actions, reviews, notifications and support. |
| 5 | Admin operations | Add review queues, customers, bookings, editable categories and locations, content, support, finance foundation and audited actions. |
| 6 | Shared marketplace lifecycle | Add transactional booking transitions, capacity checks, payment state, verified reviews and notifications. Run customer-vendor-admin lifecycle tests. |
| 7 | Production readiness | Evaluate OTP, SMS and payment sandbox providers, data and media hosting, backups, monitoring, security, and draft policies. |
| 8 | Business operations | Implement approved commissions, refunds, settlements, financial reports, analytics and support procedures. |
| 9 | Pilot | Onboard verified vendors in Armoor and Nizamabad and run acceptance testing. Request separate production release approval. |
