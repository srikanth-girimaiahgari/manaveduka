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

Authentication failures return 401, invalid inputs normally return 400, and production-mode demo sign-in returns 503. Vendor and admin APIs are planned for later milestones.
