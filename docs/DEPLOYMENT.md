# Deployment and release approvals

## Local-first policy

Use Docker Compose on `http://localhost:3000`. Keep the named PostgreSQL volume. GitHub Actions builds and tests the application, then publishes the tested Docker image on successful pushes to `main`. Netlify releases are manual and require approval.

The current Netlify site is a manually published static browsing preview. Its public files do not connect to PostgreSQL. The repository sets `build.ignore = "exit 0"` to skip Git-connected builds once the configuration is present on the triggering branch. Netlify build hooks can bypass the ignore command. Repository settings alone cannot prove the current dashboard configuration or existing hooks.

## Docker image releases

The [CI workflow](../.github/workflows/ci.yml) starts temporary app and PostgreSQL containers on a GitHub-hosted runner. It stops them after the tests. The database volume and test records stay on that runner. The separate publish job loads the tested app image and pushes it to GitHub Container Registry using the workflow's `GITHUB_TOKEN`.

```sh
docker pull ghcr.io/srikanth-girimaiahgari/manaveduka:latest
```

For a repeatable rollout or rollback, pull `:sha-<full-commit-sha>` for the release you want, or pin the digest reported by the publishing step. Private packages require registry authentication and package access. The image starts in production mode by default. Supply the target database settings when starting a container and serve it behind HTTPS. The local Compose file starts a development build with demo authentication enabled.

The registry stores images. Running the release continuously requires a Docker host and PostgreSQL. This workflow publishes to GHCR and leaves the separately hosted Netlify preview in place.

### Keep a Windows Docker Desktop checkout up to date

Run [scripts/install-local-updater.ps1](../scripts/install-local-updater.ps1) once as the Windows user who runs Docker Desktop. It schedules a check every five minutes while that user is signed in. The task verifies that the `main` run successfully published an image, fast-forwards a clean checkout to that tested commit, and runs `docker compose up -d --build --no-deps app` on the laptop. It records a release only after the app health check succeeds. Local edits and branches are left alone. The installer and updater use outbound Git and HTTPS access.

Use `scripts/update-local-app.ps1 -CheckOnly` to verify the published commit without updating Docker. The task writes its last error and applied revision under `%LOCALAPPDATA%\ManaVeduka`. Disable **ManaVeduka local Docker update** in Task Scheduler to pause it.

### Instagram vendor autofill

Supply `META_IG_ACCOUNT_ID`, `META_IG_ACCESS_TOKEN`, and `META_GRAPH_VERSION` to Express. For Docker Compose, put them in your ignored `.env` and recreate the app container. Use a Meta app configured for Instagram API with Facebook Login and Business Discovery access. The account ID is the calling professional Instagram account ID. Use a supported Graph API version for your Meta app. See [Meta's Instagram API documentation](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api).

In the vendor form, enter a public professional profile link and choose **Find Instagram details**. Review the available name, bio, and website, then select a profile photo or portfolio images to copy. The app fills blank text fields and ranks the returned recent posts by likes plus comments when those counts are supplied. The vendor still enters private contact details, service areas, categories, and pricing. Imported photos are subject to the app's JPEG limits and stay private until attached to a visible approved listing.

## Environment configuration

| Variable | Purpose |
| --- | --- |
| POSTGRES_USER, POSTGRES_DB, POSTGRES_PASSWORD | Compose database role, name and password. Use the existing database's values in the ignored local environment file. |
| PGHOST, PGUSER, PGDATABASE, PGPASSWORD, PGPORT | Standard database settings supplied to Express. A hosted process can use DATABASE_URL instead. |
| NODE_ENV, DEMO_MODE | Authentication mode. Demo authentication requires development and an explicitly enabled demo flag. |
| COOKIE_SECURE | Set to true for an HTTPS backend. |
| PORT, APP_PORT | Node listener port and Compose host port. Both default to 3000 in the local workflow. |
| TEST_BASE_URL, CHROME_PATH | Test target and optional path to installed Chrome. |

## Netlify dashboard approval

With the project owner's approval, go to **Project configuration → Developer settings → Continuous deployment → Build settings → Configure**, set **Build status** to **Stopped builds**, and save. This covers production builds, branch deploys, deploy previews and build hooks while leaving the last published site online. Under **Continuous deployment**, inspect the connected repository, production branch, branch and preview settings, and build hooks before resuming feature-branch pushes. See [Netlify's build controls](https://docs.netlify.com/build/configure-builds/stop-or-activate-builds/) and [ignore rules](https://docs.netlify.com/build/configure-builds/ignore-builds/).

## Approved release and rollback

1. Confirm the approved commit and passing local and GitHub Actions checks.
2. Review migrations and take a protected database backup before any future backend release. Rehearse restoration on a separate database.
3. Merge the approved commit. Record the current Netlify deploy ID before uploading the new preview.
4. Run `npm run build:preview` and publish only the approved `dist/` artifact using authenticated Netlify manual deployment. Keep continuous builds stopped.
5. Verify the assigned HTTPS URL and static assets, then record the new deploy ID. If needed, restore the previous published deploy in Netlify. Treat database restoration as a separate decision because it can overwrite newer records.

## Future backend hosting

The current preview remains suitable for browsing. A full marketplace needs Express and a persistent PostgreSQL database. One compatible pilot option is to serve the browser and API from the existing Docker image on a Render web service with managed PostgreSQL. Same-origin hosting preserves existing cookie semantics and avoids introducing CORS configuration. Render advertises entry-level Docker compute at USD 7/month. PostgreSQL, storage, backups and traffic add cost and require a quote before approval. Another option keeps Netlify for static assets and proxies the API to a separately hosted Express service. It adds deployment coordination and cookie and redirect testing. No provider or plan is selected. [Render Docker plans](https://render.com/hosting/docker) · [Render pricing](https://render.com/pricing).
