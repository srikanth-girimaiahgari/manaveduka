# Deployment and release approvals

## Local-first policy

Use Docker Compose on `http://localhost:3000`. Keep the named PostgreSQL volume. GitHub Actions builds and tests the application. The workflow contains no Netlify deployment steps. Work on local feature branches until Netlify build controls have been verified. Merge to the production branch and publish only after explicit approval.

The current Netlify site is a manually published static browsing preview. Its public files do not connect to PostgreSQL. The repository sets `build.ignore = "exit 0"` to skip Git-connected builds once the configuration is present on the triggering branch. Netlify build hooks can bypass the ignore command. Repository settings alone cannot prove the current dashboard configuration or existing hooks.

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
