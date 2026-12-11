# Mana Veduka

Mana Veduka is a celebration services marketplace. It runs an Express app and PostgreSQL 16 in Docker Compose. The local app is available at http://localhost:3000 and its database health check is at http://localhost:3000/health.

## Repository structure

```text
manaveduka/
├── .github/
│   └── workflows/
│       └── ci.yml
├── brand-kit/                        Original brand artwork
├── data/
│   └── catalog.json                 Sample vendor listings and packages
├── db/
│   └── schema.sql                   PostgreSQL tables and migrations
├── docs/                            Architecture, API, deployment, and other guides
├── public/                          Browser files served by Express and Netlify
│   ├── index.html                   Marketplace entry page
│   ├── app.js                       Customer pages and booking flow
│   ├── styles.css                   Shared styling
│   ├── staff.js                     Staff sign-in and dashboard setup
│   ├── vendor-onboarding.js         Vendor and admin dashboard screens
│   ├── staff.css                    Dashboard styling
│   ├── i18n.js                      English and Telugu interface text
│   ├── theme.js                     Light, Dark, and System appearance
│   ├── media.js                     Photo upload controls
│   ├── photos.js                    Sample image references
│   ├── dev-reload.js                Browser live reload
│   ├── assets/
│   │   └── branding/                Logos, icons, and favicon
│   ├── portfolio/                   Sample vendor photos
│   ├── celebration-hero.jpg
│   └── wedding-hero.jpg
├── scripts/
│   ├── build-netlify-preview.js
│   ├── provision-staff.js
│   └── provision-staff.ps1
├── server/                          Express backend
│   ├── server.js                    Server entry point and customer API
│   ├── staff-routes.js              Staff login, sessions, and protected pages
│   ├── staff-credentials.js         Staff passwords and account provisioning
│   ├── vendor-onboarding.js         Vendor applications, listings, and calendar API
│   ├── media-routes.js              Image upload and access rules
│   ├── dev-reload.js                Development endpoint for browser live reload
│   └── views/
│       └── staff.html               Vendor and admin HTML shell
├── test/                            Unit, integration, and browser tests
├── .dockerignore
├── .gitignore
├── compose.yaml
├── Dockerfile
├── netlify.toml
├── package.json
├── package-lock.json
└── README.md
```

## Where to start

| To change | Open |
| --- | --- |
| Customer pages and styling | [public/app.js](public/app.js) and [public/styles.css](public/styles.css) |
| Vendor and admin dashboards | [public/vendor-onboarding.js](public/vendor-onboarding.js) and [public/staff.css](public/staff.css) |
| API behavior | [server/](server/) and the [API reference](docs/API_DOCUMENTATION.md) |
| Database tables or sample listings | [db/schema.sql](db/schema.sql) or [data/catalog.json](data/catalog.json) |
| Local startup, tests, or release steps | [compose.yaml](compose.yaml), [test/](test/), and the [deployment guide](docs/DEPLOYMENT.md) |

## Local setup

Install Docker Desktop with Compose v2.23 or newer. Create a local, ignored `.env` with `POSTGRES_PASSWORD` set. For the existing database volume, use the password already assigned to its database role. `POSTGRES_USER` and `POSTGRES_DB` default to `mana` and should match the existing volume. For a new volume, choose a local password.

```sh
docker compose up --build -d
docker compose ps
```

Compose's local app uses development mode. Use fictional details and OTP `5387` to register or sign in. PostgreSQL stores profile changes, preferred language, saved vendors, and bookings. Vendor availability is checked by date and the database rejects competing bookings for the same vendor and date. Payments and vendor identities use sample data, and Instagram buttons currently link to Instagram's home page.

Local vendors can use **Become a partner**, create an account at `/vendor/register`, and login to complete their business application at `/vendor/onboarding`. Administrators sign in at `/admin/login` after a trusted operator provisions their account using [SECURITY.md](docs/SECURITY.md). They review submissions from `/admin/dashboard`. Approved businesses appear in local category listings with profile details and starting prices. Approved vendors can enable online reservations by setting a fixed package price.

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

The browser suite covers desktop, tablet and mobile at the eight widths listed in [TESTING.md](docs/TESTING.md).

## From local testing to a published Docker image

1. Validate changes with an isolated Compose project and a test PostgreSQL volume. See the [testing guide](docs/TESTING.md).
2. Push the changes to GitHub. Actions runs npm checks, builds the app image, starts the app and PostgreSQL on a temporary GitHub-hosted runner, and runs the integration and Chrome tests. The job logs show **Show runner containers** and **Stop Compose services**. Your local Docker Desktop stack is managed independently through local Compose commands.
3. On a successful push to `main`, Actions publishes the same tested app image to **`ghcr.io/srikanth-girimaiahgari/manaveduka`**. Use `:sha-<full-commit-sha>` for a specific release or `:latest` for the current published release. Pull requests run the checks without publishing.

Publishing makes the image available to pull. A long-running deployment requires a Docker host to pull and start it with its PostgreSQL configuration. The [deployment guide](docs/DEPLOYMENT.md) explains the image and Netlify release paths.

The [Windows local updater](docs/DEPLOYMENT.md#keep-a-windows-docker-desktop-checkout-up-to-date) can apply successful releases automatically to this checkout while Docker Desktop is running.

## Netlify browsing preview

The published Netlify site is a static browsing preview. Develop and test at localhost:3000. After explicit approval, `npm run build:preview` prepares `dist/` for manual publication. The preview has the public frontend and sample catalog. Sign-in and booking tests run on the local Docker app. See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for the release gate and dashboard settings.

## Vendor and admin workspaces

Approved vendors can edit their business profile and add up to eight HTTPS portfolio images at `/vendor/dashboard`. A fixed package price enables checkout with payment arranged directly with the vendor. Vendors can block or reopen dates at `/vendor/calendar` and see confirmed bookings and customer contact details for their own business.

Once [Meta Business Discovery is configured](docs/DEPLOYMENT.md#instagram-vendor-autofill), a vendor can use their Instagram profile link to fill blank business details and choose photos to import.

Administrators can see review and listing counts at `/admin/dashboard`, then search, edit, archive, restore, and inspect availability at `/admin/vendors`. Vendor profile edits appear in listing history. Admin calendar views omit customer contact details.

The container runs with production staff cookie settings when launched with `NODE_ENV=production` behind HTTPS. Customer sign-in still needs a production OTP provider, and the development OTP is disabled in production. The Netlify preview is a static catalog.

The header's appearance control offers Light, Dark, and System across the marketplace and both staff portals. Signed-in customers, vendors, and administrators can upload or remove a private profile photo. Vendors can upload a business logo and up to eight work photos during application or listing edits. Images become public when they are attached to an approved, visible listing.

Vendor dashboards show confirmed bookings and their value for the current week and month in India Standard Time. These amounts reflect reservations, with payment arranged directly. Admin reports show active approved vendors by service and recorded platform fees. The database currently records no collected fees because checkout has no integrated payment provider.

## Repository file guide

### Application and data

| Path | What it does |
| --- | --- |
| [server/server.js](server/server.js) | Starts Express, connects to PostgreSQL, applies the schema, serves the frontend, and registers customer APIs for sign-in, profiles, wishlists, and bookings. |
| [server/staff-routes.js](server/staff-routes.js) | Handles vendor and admin login, sessions, role checks, and protected dashboard pages. |
| [server/staff-credentials.js](server/staff-credentials.js) | Validates staff credentials, hashes and verifies passwords, and provisions accounts. |
| [server/vendor-onboarding.js](server/vendor-onboarding.js) | Implements vendor applications, moderation, listings, calendar controls, and dashboard reporting. |
| [server/media-routes.js](server/media-routes.js) | Validates image uploads and controls access to profile photos and vendor media. |
| [server/dev-reload.js](server/dev-reload.js) | Exposes the local endpoint the browser checks for static file changes. |
| [server/views/staff.html](server/views/staff.html) | HTML shell served by Express for staff login, registration, and dashboards. |
| [db/schema.sql](db/schema.sql) | Defines PostgreSQL tables, indexes, and additive schema changes applied at startup. |
| [data/catalog.json](data/catalog.json) | Sample categories, vendor listings, and packages used by the app and Netlify preview. |

### Browser files

| Path | What it does |
| --- | --- |
| [public/index.html](public/index.html) | Marketplace HTML shell, page metadata, and script loading. |
| [public/app.js](public/app.js) | Renders customer pages and handles browsing, profiles, and checkout. |
| [public/styles.css](public/styles.css) | Shared styles for layout, navigation, breakpoints, and both color themes. |
| [public/i18n.js](public/i18n.js) | English and Telugu interface text. |
| [public/theme.js](public/theme.js) | Stores and applies Light, Dark, or System appearance. |
| [public/media.js](public/media.js) | Resizes browser-selected photos and renders the profile photo controls. |
| [public/photos.js](public/photos.js) | Maps sample image keys to URLs used by the storefront. |
| [public/staff.js](public/staff.js) | Handles staff sign-in, language selection, and dashboard initialization. |
| [public/vendor-onboarding.js](public/vendor-onboarding.js) | Renders vendor forms, review queues, calendars, media uploads, and reporting cards. |
| [public/staff.css](public/staff.css) | Layout and component styles specific to the staff portals. |
| [public/dev-reload.js](public/dev-reload.js) | Refreshes the browser when the development server reports a change. |
| [public/celebration-hero.jpg](public/celebration-hero.jpg), [public/wedding-hero.jpg](public/wedding-hero.jpg) | Celebration and wedding hero photographs. |
| [public/portfolio/](public/portfolio/) | Numbered sample photos used in vendor galleries. |
| [public/assets/branding/](public/assets/branding/) | Served brand files. `logo-primary` and `logo-transparent` are wordmarks, `logo-dark` is the dark-background variant, and `logo-telugu` is the Telugu wordmark. `monogram` is the standalone mark, `app-icon` is for devices, and `favicon.ico` is for browser tabs. |
| [brand-kit/](brand-kit/) | Reference copies of the brand artwork. Its [README](brand-kit/README.txt) describes the kit. Edit the served copies under `public/assets/branding/` to change the app. |

### Tooling and configuration

| Path | What it does |
| --- | --- |
| [package.json](package.json), [package-lock.json](package-lock.json) | npm commands and dependencies, plus the exact versions npm installs. |
| [compose.yaml](compose.yaml), [Dockerfile](Dockerfile) | Local Express and PostgreSQL services, file watching, and the production app image. |
| [netlify.toml](netlify.toml) | Static preview build and publish directory settings. |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | GitHub Actions stages for npm checks, Docker and browser tests, and the result summary. |
| [.gitignore](.gitignore), [.dockerignore](.dockerignore) | Files excluded from Git tracking and the Docker build context, respectively. |
| [scripts/build-netlify-preview.js](scripts/build-netlify-preview.js) | Copies the public frontend and sample catalog into the generated `dist/` folder. |
| [scripts/provision-staff.js](scripts/provision-staff.js), [scripts/provision-staff.ps1](scripts/provision-staff.ps1) | Staff account provisioning command and its Windows password-prompt wrapper. |

### Tests

| Path | Coverage |
| --- | --- |
| [test/catalog.test.js](test/catalog.test.js) | Sample catalog categories and package prices. |
| [test/preview.test.js](test/preview.test.js) | Netlify preview content and deployment boundaries. |
| [test/api.integration.js](test/api.integration.js) | Customer sessions, profiles, wishlists, and booking persistence. |
| [test/staff.integration.js](test/staff.integration.js) | Staff authentication, role separation, and profile photo access. |
| [test/onboarding.integration.js](test/onboarding.integration.js) | Vendor approval, listings, image visibility, calendars, and reporting. |
| [test/frontend.smoke.js](test/frontend.smoke.js) | Responsive customer browsing and booking flows in Chrome. |
| [test/onboarding.browser.js](test/onboarding.browser.js) | Vendor and admin dashboard flows in Chrome, from onboarding through booking. |

### Further reading

- [Architecture](docs/ARCHITECTURE.md) describes how the browser, Express, and PostgreSQL fit together.
- [API reference](docs/API_DOCUMENTATION.md) lists endpoint behavior and access rules.
- [Database schema](docs/DATABASE_SCHEMA.md) explains tables, relationships, and migrations.
- [Deployment](docs/DEPLOYMENT.md) covers hosting, release verification, and rollback.
- [Security](docs/SECURITY.md) covers credentials, sessions, and staff provisioning.
- [Testing](docs/TESTING.md) explains how to run the suites and what they cover.
- [Roadmap](docs/ROADMAP.md) tracks planned work, and the [changelog](docs/CHANGELOG.md) records shipped changes.
