# Current API

Express accepts same-origin JSON requests. Errors follow `{"error":"CODE"}`. Local authentication uses the `mv_session` cookie. Public preview catalog files are static.

| Method and path | Access | Purpose and inputs |
| --- | --- | --- |
| GET /health | Public | Checks database connectivity. |
| GET /api/config | Public | Returns demo mode configuration. |
| GET /api/vendors | Public | Returns the sample catalog and public fields for approved, active vendor applications. Approved entries include `listingId`, `startingPrice` and category, with one entry per selected category. |
| GET /api/availability | Public | Checks the sample `vendor` and ISO `date`. |
| POST /api/login | Local demo | Accepts `phone`, `otp`, and optional `name` and `email` for registration. Issues a customer session. |
| POST /api/logout | Customer | Revokes the active session. |
| GET /api/me | Customer | Returns the current customer's profile. |
| PUT /api/me | Customer | Updates `name`, `email`, `location` and `language`. |
| GET /api/wishlist | Customer | Returns saved vendor keys. |
| POST /api/wishlist | Customer | Saves the named `vendor`. Repeated saves are idempotent. |
| GET /api/bookings | Customer | Returns the current customer's booking history. |
| POST /api/bookings | Customer | Accepts `vendor`, `package`, `date`, `time`, `address`, and optional contact and event fields. The server calculates the simulated price. A vendor-date conflict returns 409. |

Authentication failures return 401, invalid inputs normally return 400, and production-mode demo sign-in returns 503.

## Staff portal APIs

`{role}` is either `vendor` or `admin`. These routes use the `mv_staff` cookie. The role is determined by the endpoint and database account, and an account's reported identity always comes from its session.

| Method and path | Access | Purpose |
| --- | --- | --- |
| POST /api/{role}/login | Public | Accepts email and password for the named portal, and issues its staff cookie. |
| GET /api/{role}/me | Matching staff role | Returns the signed-in account's ID, email and role. |
| POST /api/{role}/logout | Matching staff role | Revokes the session and clears its cookie. |
| POST /api/vendor/register | Local demo only | Accepts `email`, `password` and `confirmPassword`. Creates a vendor account without issuing a session. Duplicate email in the vendor portal returns 409. |

Invalid or expired sessions return 401. A valid session from the other role returns 403. A login that exceeds the rate limit returns 429 with a Retry-After header. Staff pages live at `/{role}/login` and `/{role}/dashboard`. The dashboard checks the role before it serves HTML.

## Vendor onboarding

| Method and path | Access | Purpose |
| --- | --- | --- |
| GET /api/vendor/application | Vendor | Returns the signed-in vendor's application and available category keys. |
| PUT /api/vendor/application | Vendor | Saves `profile` for the signed-in vendor. Send `version: 0` for a new draft, or the returned version for an editable draft, rejected or information-requested profile. |
| POST /api/vendor/application/submit | Vendor | Submits complete details using the saved `version`. Incomplete details return 422. |
| GET /api/admin/applications | Admin | Lists applications by `status` (default submitted) with an optional `after` cursor. Unsubmitted drafts are private. |
| GET /api/admin/applications/:id | Admin | Reads a submitted application and its latest review history. |
| POST /api/admin/applications/:id/review | Admin | Applies `decision` using `version` and optional `note`. Information requests, rejections and suspensions require a reason. |

Stale edits or invalid state transitions return 409. The public catalog excludes account IDs, owner names, private addresses, phone numbers, account emails and review notes. Approved listings support discovery now. Their package booking and wishlist integration are planned for later milestones.

## Vendor directory

| Method and path | Access | Purpose |
| --- | --- | --- |
| GET /api/admin/vendors | Admin | Lists managed vendor listings with `status`, business-name `search`, and `after` cursor. |
| GET /api/admin/vendors/:id | Admin | Reads editable public fields and recent listing history. |
| PUT /api/admin/vendors/:id | Admin | Updates public `profile` fields using the current `version` and a required `note`. |
| POST /api/admin/vendors/:id/visibility | Admin | Accepts `action` of archive or restore, the current `version`, and a required `note`. |

Directory actions are audited. An archived listing stays out of public results. Restoring a previously suspended listing keeps it suspended. The static sample catalog is managed separately.

## Vendor dashboard and availability

- `PUT /api/vendor/listing` accepts a complete `profile` and current `version` for the signed-in vendor's approved listing. Optional `onlinePrice` must be a whole-rupee fixed price at least as high as `startingPrice`. Vendor edits are logged.
- `GET /api/vendor/calendar?month=YYYY-MM` returns the month's blocks and reservations for the signed-in vendor. `PUT /api/vendor/calendar` accepts `{ date, blocked }`. A reserved date returns `409 DATE_UNAVAILABLE`.
- `GET /api/admin/overview` returns review, live, suspended, and archived counts. `GET /api/admin/vendors/:id/calendar?month=YYYY-MM` returns the listing calendar without customer contact details.
- Use `listing:<listingId>` as the vendor key for wishlist, availability, and booking requests for an onboarded vendor. A booking also includes the displayed package `price`. If the vendor changes it before booking, checkout returns `409 PRICE_CHANGED`. Sample catalog requests still use their existing vendor names.

### Reports and images

- `GET /api/vendor/overview` returns confirmed reservation counts and booked value for the current calendar week and month in India Standard Time. `GET /api/admin/overview` includes total and live vendor counts by service and recorded platform fees.
- Customers, vendors, and administrators use `GET`, `PUT`, and `DELETE` at their existing account route plus `/photo`. Upload requests use an `image/jpeg` body of at most 512 KiB. Profile photos require the owner's session.
- `POST /api/vendor/media` accepts a JPEG under the same size limit and returns a URL to include in the vendor's logo or portfolio. The owner and administrators can see pending uploads. Customers can see attached images from active, approved, visible listings.
