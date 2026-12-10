# Mana Veduka

Mana Veduka is a celebration services marketplace. It runs an Express app and PostgreSQL 16 in Docker Compose. The local app is available at http://localhost:3000 and its database health check is at http://localhost:3000/health.

## Local setup

Install Docker Desktop with Compose v2.23 or newer. Create a local, ignored `.env` with `POSTGRES_PASSWORD` set. For the existing database volume, use the password already assigned to its database role. `POSTGRES_USER` and `POSTGRES_DB` default to `mana` and should match the existing volume. For a new volume, choose a local password.

```sh
docker compose up --build -d
docker compose ps
```

Compose's local app uses development mode. Use fictional details and OTP `5387` to register or sign in. PostgreSQL stores profile changes, preferred language, saved vendors, and bookings. Vendor availability is checked by date and the database rejects competing bookings for the same vendor and date. Payments and vendor identities use sample data, and Instagram buttons currently link to Instagram's home page.

Local vendors can use **Become a partner**, create an account at `/vendor/register`, and login to complete their business application at `/vendor/onboarding`. Administrators sign in at `/admin/login` after a trusted operator provisions their account using [SECURITY.md](SECURITY.md). They review submissions from `/admin/dashboard`. Approved businesses appear in local category listings with profile details and starting prices. Packages for approved listings are a later milestone.

The **Vendor directory** at `/admin/vendors` lets admins search approved and suspended listings, edit public business details, and archive or restore listings. Archiving removes an entry from marketplace discovery while retaining its history.

## Live development

```sh
docker compose up --build --watch
```

Compose syncs frontend changes and the open browser reloads automatically. Express restarts after changes to backend code, schema, or catalog. Dependency changes rebuild the app image. For troubleshooting, run `docker compose logs -f app`. `docker compose down` stops the stack and retains its database volume. Reuse the same Compose project name to keep the same volume.

## Production image

```sh
docker build -t manaveduka:production .
```

The image defaults to `NODE_ENV=production`. Supply PostgreSQL credentials from the deployment environment via `DATABASE_URL` or the standard `PG*` settings. Use `COOKIE_SECURE=true` on HTTPS deployments. The production image disables dummy OTP authentication and live reload. The repository currently provides local demo authentication only.

## Tests

Run `npm ci`, `npm run build`, and `npm test` with Node 22. The npm build checks JavaScript syntax because Express serves the static frontend directly. Start an isolated development Compose stack or an equivalent test instance for the persistence tests. The suites create synthetic accounts and bookings in the database served by `TEST_BASE_URL`, which defaults to `http://localhost:3000`.

```sh
npm run test:integration
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
npm run test:browser
```

The browser suite covers desktop, tablet and mobile at the eight widths listed in [TESTING.md](TESTING.md). GitHub Actions validates npm, runs Compose integration and browser smoke tests, and reports both results.

## Netlify browsing preview

The published Netlify site is a static browsing preview. Develop and test at localhost:3000. After explicit approval, `npm run build:preview` prepares `dist/` for manual publication. The preview has the public frontend and sample catalog. Sign-in and booking tests run on the local Docker app. See [DEPLOYMENT.md](DEPLOYMENT.md) for the release gate and dashboard settings.

## Project documentation

- [Roadmap](ROADMAP.md) and [architecture](ARCHITECTURE.md)
- [Database schema](DATABASE_SCHEMA.md) and [API](API_DOCUMENTATION.md)
- [Deployment](DEPLOYMENT.md), [security](SECURITY.md), and [testing](TESTING.md)
- [Changelog](CHANGELOG.md)

## Vendor and admin workspaces

Approved vendors can edit their business profile and add up to eight HTTPS portfolio images at `/vendor/dashboard`. A fixed package price enables checkout with payment arranged directly with the vendor. Vendors can block or reopen dates at `/vendor/calendar` and see confirmed bookings and customer contact details for their own business.

Administrators can see review and listing counts at `/admin/dashboard`, then search, edit, archive, restore, and inspect availability at `/admin/vendors`. Vendor profile edits appear in listing history. Admin calendar views omit customer contact details.

The container runs with production staff cookie settings when launched with `NODE_ENV=production` behind HTTPS. Customer sign-in still needs a production OTP provider, and the development OTP is disabled in production. The Netlify preview is a static catalog.

The header's appearance control offers Light, Dark, and System across the marketplace and both staff portals. Signed-in customers, vendors, and administrators can upload or remove a private profile photo. Vendors can upload a business logo and up to eight work photos during application or listing edits. Images become public when they are attached to an approved, visible listing.

Vendor dashboards show confirmed bookings and their value for the current week and month in India Standard Time. These amounts reflect reservations, with payment arranged directly. Admin reports show active approved vendors by service and recorded platform fees. The database currently records no collected fees because checkout has no integrated payment provider.
