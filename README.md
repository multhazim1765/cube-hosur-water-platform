# CUBE IITM | Hosur Women’s Hostel Water Management

The technician, manager and client views share a React frontend, a Next.js API and a MySQL database. People sign in with email and password (Better Auth, sessions stored in MySQL). Access is by invitation only. Technicians check in and out with GPS, which the server verifies against the configured site. The demo and project workspaces are separate. See [PROJECT.md](PROJECT.md) for the workflow.

## Run locally

Install Node.js 24 with npm and start MySQL 8.4. Copy `.env.example` to `.env.local`. Set a local database password and a `BETTER_AUTH_SECRET` of at least 32 random characters:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

To start MySQL with Docker Compose, run the following from this folder.

```sh
docker compose --env-file .env.local up -d --wait
npm ci
npm run setup                       # base schema + migrations
npm run auth:bootstrap -- --email you@example.org --name "Your Name"
npm run dev
```

If you already have a MySQL server, skip the Docker command. Create the database and a dedicated account, then set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER` and `MYSQL_PASSWORD` in `.env.local`. Setup and migrations need CREATE and REFERENCES on the database. The running application needs SELECT, INSERT, UPDATE and DELETE (DELETE is used for expired sessions and verification tokens). For a local server, use its loopback address, such as `127.0.0.1`. For a remote server, use `MYSQL_TLS=1` and a trusted certificate.

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and sign in. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.

To run the production build locally, use `npm run build` and `npm start` in place of `npm run dev`. Start MySQL before either mode. With Docker, the `mysql-data` volume retains your workspaces and uploads across restarts.

If this Windows workspace already has a standalone copy of MySQL under `.mysql`, start that database in one PowerShell window and the app in another. The existing database uses port 3307.

```powershell
& ./.mysql/mysql-8.4.13.1-winx64/bin/mysqld.exe --defaults-file=.mysql/server.ini --console
```

```powershell
npm.cmd run setup
npm.cmd run build
npm.cmd start
```

### Local demo

With `CUBE_LOCAL_ACCESS=1`, the sign-in page shows **Open local demo**. It opens the demo workspace as the project owner without a password, so you can switch between the manager, technician and client views with sample data from the profile menu. The demo site uses sample coordinates and a 100 m radius.

The shortcut works only when all of these are true: the app URL (`BETTER_AUTH_URL`) is plain `http://`, the request reaches the server directly on a loopback address (`127.0.0.1`, `localhost` or `::1`), it did not come through a proxy, and `CUBE_DEPLOYMENT` is not `shared`. Set `CUBE_LOCAL_ACCESS=0` and `CUBE_DEPLOYMENT=shared` on every shared deployment.

## Migrations

`npm run setup` creates the original tables and then runs `npm run db:migrate`. Migrations live in `db/migrations/` and are recorded in `schema_migrations`, so each one runs once. They only add tables (`auth_user`, `auth_session`, `auth_account`, `auth_verification`, `invitations`, `attendance_requests`). They also add the demo-only site settings to an existing demo workspace. Existing workspaces, attendance history, reports, leave records and attachments are not rewritten.

Back up before migrating a database that holds real records:

```sh
mysqldump --single-transaction --hex-blob -h 127.0.0.1 -P 3307 -u <admin> -p cube_hosur_water > backup.sql
```

## Sign-in and access

**First manager.** `npm run auth:bootstrap -- --email <email> [--name "<name>"]` creates the first sign-in account and links it to the existing project owner (the first member of the project workspace). It reads the password from `CUBE_BOOTSTRAP_PASSWORD`, or asks for it when run in a terminal. Only the owner’s sign-in link, email and optionally name change; all records and members are kept. If the owner is already linked to a different account, it stops unless you pass `--force`. `--reset-password` sets a new password for an existing bootstrap account. On a database without a project workspace, it creates an empty workspace.

**Inviting people.** In **Technicians → Add member**, a manager enters a name, email and role (Technician, Project manager or Client). The app emails a single-use link that expires after `CUBE_INVITE_HOURS` (default 72). The invited person sets a password and is signed in. Sending a new invitation revokes the previous link. Expired links show an error, and the manager can use **Resend invitation** from the member’s details. Members who were already on the team list before this change, such as earlier technicians, need an invitation before they can sign in. Matching emails are not linked automatically.

**Roles and enforcement.** After sign-in, the server looks up the person’s membership in the project workspace and opens the Technician, Project manager or Client view. Every API request, attachment download and live-update stream checks the session and an active membership. Live streams re-check both at least every 5 seconds. Deactivating a member, removing them or changing their email ends their sessions immediately. Role changes apply on their next request. Only the project owner can open the demo workspace. Public sign-up is disabled. Accounts are created only through invitations and the bootstrap command.

**Sessions.** Sessions last 7 days and are stored in MySQL, with no client-side cache, so a sign-out or revocation takes effect immediately. Cookies are `HttpOnly` and `SameSite=Lax`. When `BETTER_AUTH_URL` starts with `https://`, cookies are also `Secure` and carry the `__Secure-` prefix. Sign-in is rate limited to 10 attempts a minute, and reset requests to 5 every 5 minutes. Users sign out from the profile menu.

**Password reset.** Use **Forgot password?** on the sign-in page. The emailed link is valid for 1 hour and works once. Resetting signs the account out everywhere.

### Email settings

For GitHub/Vercel hosting and the Resend DNS setup, see [docs/HOSTING.md](docs/HOSTING.md).
After adding SMTP settings to `.env.local`, `npm run email:verify` checks the
connection and credentials without sending a message.

Invitations and password resets need SMTP in the server environment:

| Variable | Purpose |
| --- | --- |
| `SMTP_HOST`, `SMTP_PORT` | SMTP server and port. Port 587 uses STARTTLS and port 465 uses implicit TLS. |
| `SMTP_SECURE` | `1` forces implicit TLS. The default follows the port. |
| `SMTP_USER`, `SMTP_PASSWORD` | SMTP credentials. |
| `SMTP_URL` | Alternative to the variables above, for example `smtps://user:pass@smtp.example.org:465` |
| `MAIL_FROM` | Sender address, for example `CUBE Hosur Water <no-reply@your-domain>`. The provider must authorize this sender (SPF/DKIM). |
| `CUBE_INVITE_HOURS` | Invitation lifetime in hours (default 72) |

Without SMTP, the app shows the inviting manager a link to share privately, and a reset link is printed only to the server console on a local `http://` install. Configure SMTP on any shared deployment.

### Shared deployment checklist

- Serve over HTTPS and set `BETTER_AUTH_URL=https://your-host`. Keep `BETTER_AUTH_SECRET`, MySQL and SMTP credentials in server environment variables, not in the repository.
- Set `CUBE_LOCAL_ACCESS=0` and `CUBE_DEPLOYMENT=shared`.
- If the app is behind a reverse proxy, forward the `Host` header. List any extra public origins in `BETTER_AUTH_TRUSTED_ORIGINS`.
- Run `npm run setup` (it is idempotent), then `npm run auth:bootstrap` once.

## GPS attendance

**Site settings.** A project manager opens **Project settings → GPS attendance site** and enters the Hosur site latitude and longitude in decimal degrees, the allowed radius (20–2,000 m) and the accuracy threshold (5–500 m), then turns on GPS attendance. In the project workspace, check-in stays unavailable until real coordinates are saved and enabled. The 100 m radius applies to demo data only. Technicians never receive the coordinates.

**Technician flow (My shift).** The screen shows the assigned site, current shift status, last attendance time (IST) and a large **Check in** or **Check out** button. The phone’s location is requested only when that button is tapped. The screen shows locating, saved, outside the site, low accuracy, stale reading, permission denied, location unavailable and connection failure states. Retry is offered where it can help. **Request manager review** is offered for outside-site, low-accuracy, denied and unavailable attempts. A punch is shown as saved only after the server confirms it.

**Server checks.** For each tap, the server verifies the session, active technician membership, shift state, approved leave and site settings. It requires a reading no older than 120 seconds by the device’s timestamp, an accuracy within the threshold and a haversine distance within the radius. Accepted punches use the server’s clock and are displayed in IST. Each tap carries a request ID. Repeated taps or network retries with the same ID return the original result and never punch twice. Every attempt is recorded in `attendance_requests` with its coordinates, accuracy, distance and outcome. Location fields are ignored on every other kind of request.

**Exceptions.** A review request is stored as a pending exception and never changes the technician’s confirmed shift. A manager approves or declines it on the **Attendance** page and must give a reason. The decision, reviewer and time are recorded. An approved check-in starts a shift at the attempted time. An approved check-out closes the open shift at that time. A later verified punch for the same action supersedes a pending request.

**Client view.** Clients see confirmed check-in and check-out times only. The client API leaves out coordinates, distances, accuracy, verification details, exception records and notes.

## Attendance selfies

For installable Android and iPhone apps, see [mobile/README.md](mobile/README.md).
The mobile frontend shares these screens and uses native camera/GPS through
Capacitor, with `https://cube.multo.dev` as its default hosted backend.

Each check-in and check-out now opens the front camera. MediaPipe BlazeFace runs in
the browser and requires exactly one visible face before capture. The technician
can preview and retake the selfie, then confirm to obtain a fresh GPS reading and
submit the photo with the attendance attempt. The camera stops on preview, cancel
or navigation. Camera access needs HTTPS on phones (or localhost on the computer).
Allow both camera and location in the browser's site permissions.

The server requires photo evidence, a recent capture timestamp and the browser's
one-face result. It checks image size/type, fully decodes and re-encodes the image
to JPEG, strips metadata and saves it in the existing private attachments table in
the same transaction as attendance. Check-in and check-out keep separate photos.
An identical request ID returns its original result without storing another photo.
Location exception review requests also require a selfie; approval carries that
photo into the confirmed attendance record. Existing records remain readable.

Open an attendance or exception record to view its photos. Only project managers
and the technician who owns the record can fetch them; clients receive confirmed
times only. No database migration or AWS account is needed. `npm ci` and
`npm run build` prepare the pinned MediaPipe runtime; the BlazeFace model is
included in `public/` with its source and checksum in `public/FACE_MODEL.md`.

This is photo evidence with browser-side face detection. It does not identify the
person, provide liveness checks or prevent a modified client from claiming that a
face was detected. Photos remain in the private database until the workspace is
deleted; there is no automatic retention cleanup yet.

## HTTPS phone testing

Browsers allow location only on secure origins. `http://127.0.0.1` works on the computer itself, but a phone needs HTTPS.

**Option A – a tunnel (recommended).** This gives the phone a trusted certificate without installing anything on it.

```sh
npm run build && npm start                  # app on 127.0.0.1:3000
cloudflared tunnel --url http://127.0.0.1:3000  # or: ngrok http 3000
```

Set `BETTER_AUTH_URL` to the printed `https://…` address in `.env.local`, then restart `npm start`. Invitation links use this address. The local shortcut turns off automatically on HTTPS, so sign in with an invited account.

**Option B – the dev server on your Wi-Fi.** Next’s automatic development certificate covers `localhost` only, so create one for your computer’s LAN IP with [mkcert](https://github.com/FiloSottile/mkcert) and pass it in:

```sh
mkcert -install && mkcert 192.168.1.20      # your computer's LAN IP
npm run dev:https -- --experimental-https-key 192.168.1.20-key.pem --experimental-https-cert 192.168.1.20.pem
```

Set `BETTER_AUTH_URL=https://192.168.1.20:3000`, and install mkcert’s `rootCA.pem` on the phone as a trusted certificate. Both devices must be on the same network. This mode listens on all interfaces, so use it only on a trusted network, and do not commit the `.pem` files.

**Option C – the production build on your Wi-Fi.** Keep `npm start` on `127.0.0.1:3000` and put an HTTPS front on the LAN IP with an mkcert certificate in `.certs/` (not committed):

```sh
mkcert -cert-file .certs/lan.pem -key-file .certs/lan-key.pem 192.168.1.20 localhost 127.0.0.1
HTTPS_HOST=192.168.1.20 HTTPS_PORT=3443 npm run serve:https
```

Set `BETTER_AUTH_URL=https://192.168.1.20:3443` and restart `npm start`. Install mkcert's `rootCA.pem` on the phone as a CA certificate. Windows Firewall must allow inbound TCP 3443 on the Wi-Fi network's profile.

On the phone, allow location for the site when the browser asks. If it was denied earlier, re-enable it in the browser’s site settings.

## Import data from the previous D1 version

Stop the old app. Run setup on an empty MySQL database. Before opening the new app, import the local D1 database that contains the `projects` table. In a Wrangler checkout, it is the database file under `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/`, excluding `metadata.sqlite`.

```sh
npm run db:import-d1 -- path/to/database.sqlite
```

If the source has uploads, export the corresponding R2 objects under a folder with their original keys, such as `project/<uuid>`, and pass that folder as a second argument. The import preserves record versions and user IDs. It rolls back if an attachment is missing or a workspace already exists. Then run `npm run db:migrate` and `npm run auth:bootstrap`.

## TATA Pilot Water Testing

Migration `004_water_testing.sql` adds the structured MySQL tables (`testing_plans`, `testing_schedule_items`, `testing_samples`, `testing_panel_results`, `testing_parameter_readings`, `testing_evidence`, `testing_review_history`). Legacy free-text `Test` records remain readable under **Water testing → Legacy Tests**.

1. **Activate the plan (Project manager):** Open **Water testing → Configure & Activate Plan**, set the pilot start date (IST), confirm the **“Core Parameters” → Physical / Core Parameters** mapping, optionally enable any OECD toxicology tests, and activate. You can click any slot in **6-Month Schedule** to confirm or adjust its scheduled date and due window.
2. **Collect a sample & upload evidence (Technician):** Open a due test or tap **Collect / Log Sample**, enter the Sample ID, IST collection date/time, sampling point, water stream (`Treated grey water` or `Grey water inlet`), and select one or more panels. Open any panel draft to enter individual parameter readings (`Reported` including `0` or qualified values like `<0.05` / `Not detected`, `Missing`, or `Not tested`), lab dispatch/receipt/transport details, attach the PDF/JPG/PNG report, and **Save Draft** or **Submit for Review**.
3. **Review, export & client view:** Managers can **Mark Reviewed** or **Return** (with a required reason) from the sample detail modal, filter the 6-month dashboard, print the register, or **Export CSV** (one row per parameter reading). Clients see only **Reviewed** panels and their evidence (when Water testing is enabled in Client view), with internal review notes hidden.

## Source and checks

| Path | Purpose |
| --- | --- |
| `app/portal.tsx`, `app/globals.css` | Responsive portal, My shift GPS punch and print views |
| `app/auth-screen.tsx`, `app/sign-in`, `app/invite`, `app/reset-password` | Sign-in, invitation and password reset screens |
| `app/model.ts` | Roles, workflow rules, GPS validation, exceptions and demo data |
| `app/api/route.ts` | Record API, attendance punches, live updates and private downloads |
| `app/api/auth/[...all]`, `app/api/invitations` | Better Auth endpoints (allowlisted) and invitation acceptance |
| `lib/auth.ts`, `lib/access.ts`, `lib/mail.ts` | Better Auth configuration, session/identity checks, SMTP |
| `db/mysql.sql`, `db/migrations/`, `db/index.ts` | MySQL schema, migrations and data access |
| `scripts/migrate-mysql.mjs`, `scripts/bootstrap-manager.mjs` | Migration runner and first-manager setup |
| `drizzle/` | Legacy SQLite migration history |

- `npm test` runs the workflow and GPS attendance unit tests.
- `npm run build` checks the production build.
- `npm run test:integration` runs the end-to-end test against the production build: all three roles, invitations, normal, outside-site, weak and stale punches, duplicate requests, exception review, client privacy, live-stream revocation, password reset and the local shortcut. It creates and drops a temporary MySQL database. It needs an admin account in `MYSQL_ADMIN_USER`/`MYSQL_ADMIN_PASSWORD` or in `.mysql/admin.ini`. Run `npm run build` first.
