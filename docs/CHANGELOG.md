# Changelog

## Appearance, photos, and dashboard reporting

- Added shared Light, Dark, and System preferences with a mobile-friendly header control.
- Added private profile photos for customers, vendors, and administrators, plus vendor logo and portfolio uploads.
- Added weekly and monthly vendor booking totals, live vendor counts by service, and recorded platform fees.

## Vendor and admin dashboards

- Approved vendors can maintain business details, portfolio links, fixed-price booking, and monthly availability.
- Checkout and date blocking are coordinated in PostgreSQL to prevent scheduling conflicts. Confirmed bookings and customer contact details are visible in the owning vendor's calendar.
- Administrators see listing counts and can inspect availability from the vendor directory. GitHub Actions exercises both dashboards in Chrome.

## Vendor directory · Local review

- Added admin listing search and filters, audited edits to public business fields, and reversible archive and restore.
- Preserved vendor accounts, review history and the prior approval status across archiving.

## Milestone 3 · Local review

- Added the vendor business application and the admin review queue, including requests for more information, approval, rejection, suspension and reactivation.
- Published approved vendor profiles in the local marketplace while retaining the sample booking flow.
- Added versioned writes, review history, and database and browser lifecycle checks.

## Vendor sign-up · Local review

- Added a local vendor account sign-up page, duplicate-email and password confirmation checks, and a link back to sign-in.
- Kept administrator account creation behind the operator provisioning command.

## Milestone 2 · Local review

- Added password-based vendor and admin sign-in, protected role dashboards, and backend session, role and source-IP checks.
- Added a restricted staff provisioning command and additive PostgreSQL tables for accounts, sessions and rate limits.
- Added role-isolation integration checks and localized portal sign-in smoke coverage.

## Milestone 1 · Local review

- Integrated the approved Mana Veduka English and Telugu logos, monogram, browser favicon and device icon.
- Applied the approved maroon, gold and ivory palette, homepage headline, tagline and subtitle to the existing customer portal.
- Added local-first release documentation and a repository guard for Netlify Git builds.
- Extended browser smoke coverage to all eight target viewport widths and verified that the branding assets travel with the static preview.
