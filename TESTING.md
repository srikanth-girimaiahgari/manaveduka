# Local testing

Use Node 22 and the local Docker stack. Use an isolated test database when running the booking and authentication suites, which create synthetic customers and bookings. Retain the working database volume.

```sh
docker compose up -d --build
npm ci
npm run build
npm test
npm run test:integration
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
npm run test:browser
```

`TEST_BASE_URL` defaults to `http://localhost:3000`. Set `CHROME_PATH` to use an installed Chrome executable. `npm run build` checks JavaScript syntax. Unit tests validate the catalog and the static preview. Integration tests exercise authentication, account persistence, wishlist, booking conflicts and logout. Browser tests verify the English and Telugu assets and customer flows at 1920, 1440, 1366, 1024, 768, 430, 390 and 360 px.

On an isolated Compose database, run the staff role suite inside the app container. On PowerShell:

```powershell
Get-Content test/staff.integration.js -Raw | docker compose exec -T app node -
```

On Bash, run `docker compose exec -T app node - < test/staff.integration.js`. The suite creates and removes its own synthetic accounts. It exercises password verification, role and account isolation, dashboard redirects, expiration, revocation, disabled accounts, rate limiting and cross-site request rejection.

GitHub Actions runs these checks in its own Compose project. Media and payment workflows will gain dedicated tests when implemented.
