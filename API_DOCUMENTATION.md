# Current API

Express accepts same-origin JSON requests. Errors follow `{"error":"CODE"}`. Local authentication uses the `mv_session` cookie. Public preview catalog files are static.

| Method and path | Access | Purpose and inputs |
| --- | --- | --- |
| GET /health | Public | Checks database connectivity. |
| GET /api/config | Public | Returns demo mode configuration. |
| GET /api/vendors | Public | Returns sample vendors, service categories and packages. |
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

Invalid or expired sessions return 401. A valid session from the other role returns 403. A login that exceeds the rate limit returns 429 with a Retry-After header. Staff pages live at `/{role}/login` and `/{role}/dashboard`. The dashboard checks the same database-backed role before it serves HTML. Vendor onboarding and admin workflows are later milestones.
