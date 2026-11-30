# Ocmono Intelligence Multi-Organization

Orbit Marketing is the workspace application for managing clients, projects, tasks, and integration settings.

## Repository layout

- `frontend` contains the Next.js application, routes under `src/app`, feature screens, and Server Action entry points.
- `backend/app` contains backend modules, authentication, authorization, tenancy, database code, engine and provider gateways, and MySQL migrations. The frontend calls these modules in-process.
- `engines` contains tool adapters. `providers` contains provider-specific connection details.
- `packages/contracts` contains the types shared by the frontend, backend, and adapters.
- `config` lists implemented and planned integrations. Runtime engine and provider dispatch lives in the gateways.
- `infra` contains Docker Compose and the environment template. `workers` and `ops` reserve locations for future worker and operations code.

## Run locally

Use Node.js 22 or newer, npm and Docker Compose. From the repository root:

```powershell
npm install
if (-not (Test-Path .env.local)) { Copy-Item infra/env/.env.example .env.local }
```

For a new environment, set distinct values for `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` in the root `.env.local`. Keep your current values when migrating an existing installation.

```powershell
docker compose --env-file .env.local -f infra/compose.infrastructure.yml up -d --wait
npm run db:migrate
npm run dev
```

Open [Orbit](http://localhost:3000). Choose **Create an account**, verify your email, and then create or join an organization. The database connection defaults to port 3307 on localhost. Compose retains the existing `ai-seo-platform` project and named database volume. The migration command applies the schema without replacing existing records.

Admins send invitations from **Team**. The link expires after seven days and can only be accepted once by the verified account with the matching email. Editors can save records, and Viewers have read-only access. Create or switch organizations from the top bar.

### Account email

In local development, **Forgot password?** opens the new-password form directly. Generate a one-time code from the repository root with `npm run auth:reset-code -- you@example.com`, then paste it into that form. The code expires after 30 minutes. Hosted recovery still uses email.

For local development, open [Mailpit](http://localhost:8025) to find verification, invitation, and password reset messages. Mailpit captures messages locally. Accounts created before email verification was added keep their roles and records. On the next visit, sign in and use **Resend verification email** to regain organization access.

For local testing without email, set `SKIP_LOCAL_EMAIL_VERIFICATION=true` in `.env.local` and restart `npm run dev`. Direct sign-ups go to organization setup without sending a verification email. Invitations and platform administration still require verified email, and production ignores this setting.

For hosted email delivery, set the HTTPS `APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, and SMTP credentials if needed. Use `SMTP_SECURE=true` for implicit TLS. Reset links expire after 30 minutes and verification links expire after 24 hours.

To enable registration consent, configure published HTTPS links as `TERMS_URL` and `PRIVACY_URL` with a `REGISTRATION_POLICY_VERSION`. New registrations then require acknowledgement and store the policy version and acceptance time.

## Engines

Open **Settings → Integrations** as an organization Admin. Save an AI provider and model ID, then select **Test saved connection**. Set the provider API key in Organization settings or configure a shared server key as described below.

For SEO, save a mobile or desktop strategy and choose a project with a public URL. **Run SEO check** sends the URL to Google PageSpeed Insights and displays the returned score. Set `PAGESPEED_API_KEY` if required by your quota. For hosted environments, serve the app over HTTPS and set `MYSQL_SSL=true` when your database is configured for TLS.

## Organizations

Existing workspaces are organizations. They keep their existing IDs and data, with organization ownership stored in the existing `workspace_id` columns. Global accounts can belong to multiple organizations with a different role in each.

Onboarding suggests regional defaults from the browser and the selected country. Organization admins can edit the defaults under **Settings → Organization**. Clients inherit each organization preference unless an Admin or Editor sets a client-specific override on the client page. Clearing a client field restores inheritance. Stored values use country and currency codes and canonical IANA time zones.

After updating the app, run `npm run db:migrate` before starting Next.js. As an organization Admin, open **Settings → Organization** to rename the organization, enable or disable engines, set a monthly request limit, and manage organization API keys. Limits count outbound engine attempts, including failed provider responses. Invalid settings or missing required credentials are rejected before an attempt is counted. Usage resets by UTC calendar month.

To store organization-specific API keys, generate a persistent encryption key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set it as `ORGANIZATION_CREDENTIAL_KEY` in the server environment. Back it up securely alongside database backups. Shared server keys require `ALLOW_SHARED_ENGINE_CREDENTIALS=true` on the server and permission in the organization policy.

Platform admins use `/platform-admin/organizations` to view organization names and aggregate monthly engine requests. Platform access is provisioned by a database operator through the `platform_admins` table. Organization Admin membership does not grant this access. Billing, plan enforcement, client portals, and background tenant jobs are reserved for later implementation.

## Verification

```powershell
npm run lint
npm run build
npm run test:tenancy
```
