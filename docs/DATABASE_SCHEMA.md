# PostgreSQL schema

| Table | Purpose and constraints |
| --- | --- |
| customers | Customer identity and profile. Phone is unique and required. Stores name, optional email and location, and language. |
| sessions | Hash of the session token as primary key. References a customer and records creation time. |
| wishlist | Customer foreign key and category-qualified sample vendor name. The pair is unique. |
| bookings | Customer foreign key, sample vendor and package names, event date and time, address, integer total and creation time. Vendor and event date are unique. Optional contact and event type columns support older rows. |
| staff_accounts | Vendor and admin identities, normalized email, salted password hash and active flag. Role and email form a unique pair. |
| staff_sessions | Hashed staff session token, account foreign key and expiration timestamp. |
| staff_login_limits | Hash identifying the portal and client IP, attempts and window reset time. |
| vendor_applications | One record per vendor staff account, with a stable public listing UUID, validated business profile, workflow status, optimistic concurrency version, latest review note and optional archive timestamp. |
| vendor_review_events | Tracks workflow transitions and directory actions with the vendor application, actor, action, old and new status, reason, and timestamp. |

The sample vendor catalog resides in [`data/catalog.json`](../data/catalog.json). Express executes the idempotent statements in [`db/schema.sql`](../db/schema.sql) at startup. Milestone 3 adds the two vendor tables and indexes. Profile details are validated before storage. Writes use versions to prevent stale saves and competing decisions. Workflow transitions and their history entries are committed in one statement. The existing customer tables and rows are preserved.

For future migrations, preserve existing rows and volumes. Test additive changes on an isolated database and against a snapshot of an older schema. Review data backfills, uniqueness validation and restore plans before any production migration. Planned entities and sequencing are in [ROADMAP.md](ROADMAP.md).

## Vendor availability and reservations

`vendor_blocked_dates` stores one row per vendor account and blocked day. Booking and calendar writes share a lock on the associated vendor application, so a confirmed booking and a date block are mutually exclusive. Onboarded bookings use the stable listing identifier in `bookings.vendor`, with the booking-time display name stored in `bookings.vendor_name`. Earlier reservations still resolve through their original names.

Profile photos are stored in `customers.photo` and `staff_accounts.photo` as bounded JPEG data. Vendor logos and portfolios use `vendor_media`, scoped by staff account. Uploads older than one day that are absent from the saved application are pruned on the next upload. The public media route serves only images referenced by active approved listings. `bookings.collected_platform_fee` defaults to zero and excludes demo or outstanding amounts from admin earnings.
