# Hosting CUBE at cube.multo.dev

The GitHub repository contains source code and migrations only. It does not
contain the local database, credentials, certificates, APKs or project source PDF.

## Vercel

Import `multhazim1765/cube-hosur-water-platform` as a **new Next.js project** in
the selected Vercel workspace. Keep the root directory at the repository root.
`vercel.json` defines install/build commands; `.vercelignore` excludes local files
and native app projects from the web deployment upload. Do not copy the portfolio's
SPA rewrite to this project: it would replace API responses with HTML.
The repository pins Node 24, matching the tested web/mobile build environment.
If Vercel cannot connect the GitHub repository, open your GitHub installed-app
settings and give the Vercel GitHub App access to this repository, then retry
connecting it in the Vercel project's Git settings. CLI deployments do not require
this Git integration; automatic deployments after a push do.

Before deploying a working environment, provision a MySQL 8-compatible service
with verified TLS and set these Vercel environment variables:

```text
MYSQL_HOST=<database host>
MYSQL_PORT=<database port>
MYSQL_DATABASE=<database name>
MYSQL_USER=<application database user>
MYSQL_PASSWORD=<private database password>
MYSQL_TLS=1
BETTER_AUTH_SECRET=<new random secret of at least 32 characters>
BETTER_AUTH_URL=https://cube.multo.dev
CUBE_LOCAL_ACCESS=0
CUBE_DEPLOYMENT=shared
```

Keep the local `.env.local` pointing at the development database. Use a separate,
ignored environment file for the hosted database when running `npm run setup` and
`npm run auth:bootstrap -- --email <manager email>`. Setup needs CREATE and
REFERENCES; runtime needs SELECT/INSERT/UPDATE/DELETE. Bootstrap requires a new
manager password entered privately. Deploy schema/bootstrap to the cloud database,
not to the local development database. Never commit either credential file.

The current application uses MySQL-specific migrations and transactions. Verify a
provider's compatibility before choosing a MySQL-compatible alternative. A local
MySQL database cannot serve the live app reliably without exposing the computer.

Vercel's default function request/response limit is 4.5 MB. Selfies are limited to
2 MB and fit, but the existing 8 MB document/report upload feature needs direct
object-storage uploads or a suitable deployment option before large files can be
used. Its current large-request beta requires a Performance-memory plan, and large
downloads need streaming. A container host with MySQL is an alternative that keeps
the existing file-upload path. Do not describe the full 8 MB workflow as ready on
the default Vercel limits.

After the app works on its Vercel URL, add `cube.multo.dev` to the new project's
Domains settings. In Name.com, create exactly the DNS record Vercel provides.
Do not change the existing portfolio's root/www records. Wait for domain and TLS
verification, then test sign-in, role restrictions, photo attendance and downloads
from both the website and installed Android app. The native app already defaults
to `https://cube.multo.dev`.

## Email work you can do in parallel

1. Create a Resend account and add the sending domain `notify.multo.dev`.
2. Add the DNS verification records shown by Resend in Name.com and verify it.
3. Create a sending API key and save it privately in `.env.local` for local tests,
   then in Vercel's server environment for hosting:

```text
SMTP_HOST=smtp.resend.com
SMTP_PORT=587
SMTP_SECURE=0
SMTP_USER=resend
SMTP_PASSWORD=<private Resend API key>
MAIL_FROM=CUBE Hosur Water <no-reply@notify.multo.dev>
```

If `SMTP_URL` is already set, clear it when using the individual SMTP settings:
it takes precedence. Run `npm run email:verify` locally to check the connection
without sending an email. Restart the app after changing its environment.

Once the hosted URL is active, test an invitation to an address you control and
password reset for an existing account. Before hosting, emailed links point to
the local HTTPS address and require access to that network and its trusted CA.

Provider references:
- https://vercel.com/docs/functions/limitations
- https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib
- https://resend.com/docs/send-with-smtp
- https://resend.com/docs/dashboard/domains/introduction

## Container hosting alternative

The root Dockerfile builds a standalone Next.js runtime without local environment
files, databases, certificates or mobile build output. A container service can run
the existing 8 MB upload and download path without Vercel's function body limits.
The Docker image contains only the web runtime; schema setup and manager bootstrap
must be run separately against the hosted database before serving real users.

For Railway, create an app service from this GitHub repository (Dockerfile at
root), add a MySQL service and a persistent database volume, and supply the runtime
environment variables above. Use Railway's private database connection within
that project. Require verified TLS for public database connections; do not expose
the local development database. Let the host set `PORT`, generate a service URL,
then add `cube.multo.dev` and apply the exact DNS record provided by that host.
The runtime runs as an unprivileged user. Back up the database and configure
retention before storing operational attendance photos.

## Selected free testing database: TiDB Cloud Starter

Create a Starter instance at https://tidbcloud.com in **MySQL Compatible** mode.
Keep the spending limit at **0** so the instance remains within the free plan.
Choose a region available in your account and keep the application near the
database when selecting its deployment region.

Open **Connect → General** and save the host, port, database, username and password
in the ignored `.env.hosted.local` file on your own computer. The port is commonly
4000 and the initial database is commonly `test`; use the values displayed by your
instance. Keep `MYSQL_TLS=1`, `CUBE_DEPLOYMENT=shared` and the generated auth secret.
Never paste the database password into an issue, commit, chat or screenshot.

Run `npm run db:verify:hosted` to verify the connection without changing records.
The tool requires a remote host and TLS and refuses the local database. After it
succeeds, run schema setup and migration against the hosted settings, validate the
MySQL-compatible behavior, and bootstrap the first manager before deploying. The
existing integration suite remains a MySQL test; successful local checks alone
do not prove compatibility with the hosted TiDB instance.

Reference: https://docs.pingcap.com/tidbcloud/create-tidb-cluster-serverless/
