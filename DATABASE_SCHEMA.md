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

The sample vendor catalog resides in `catalog.json`. Express executes the idempotent statements in `schema.sql` at startup. Milestone 2 adds the three staff tables. The existing customer tables and rows are preserved.

For future migrations, preserve existing rows and volumes. Test additive changes on an isolated database and against a snapshot of an older schema. Review data backfills, uniqueness validation and restore plans before any production migration. Planned entities and sequencing are in [ROADMAP.md](ROADMAP.md).
