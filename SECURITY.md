# Security

## Current controls

- Demo authentication requires both development mode and the demo flag. The Docker production image defaults to production mode.
- Session cookies are HTTP-only, SameSite Strict and expire after 24 hours. Enable the Secure flag for HTTPS. PostgreSQL stores token hashes. Logout revokes the active session.
- Customer endpoints derive identity from the session. Parameterized SQL scopes profile, wishlist and booking access to the authenticated customer. Server-side validation checks booking dates, contacts, and catalog packages.
- The Netlify preview artifact contains only public assets and the sample catalog. Keep credentials and customer data outside Git and deployment artifacts.

## Next milestones

Add backend role and ownership enforcement, restricted admin provisioning, rate limits and session lifecycle tests. Keep verification documents private and restrict access to assigned reviewers. Add audit records with actor, action and reason for sensitive admin operations. Review retention, monitoring, incident response and backups before hosting customer data.

OTP provider selection, administrator MFA, live payment configuration, media access policies and legal terms are release decisions. There are no public administrative credentials.
