# Set up your own Context Home

**English** · [简体中文](setup.zh-CN.md)　 / 　[Home](../README.md) · [Vercel](#vercel) · [Cloudflare](#cloudflare) · [Copy a setup prompt](#ask-a-coding-assistant)

Just looking around? Start with the [local demo](../README.md#try-the-demo). To keep your records and reach them from a phone or a cloud assistant, prepare a dedicated database and choose one host.

## Ask a coding assistant

Open an empty folder in Codex or Claude Code. Copy this prompt and keep the name of your preferred host.

> Help me deploy https://github.com/Johnnyzlee/context-home to Vercel or Cloudflare Containers. Confirm my provider, account, project name and costs. Clone into a new directory, read AGENTS.md and docs/setup.md, check dependencies and run the local checks. Use a fresh Neon database with separate migration and runtime roles. Before creating paid resources, applying migrations or making the first public deployment, show me the target and estimated cost and wait for my confirmation. Let me sign in and enter secrets through the provider or a secure local prompt. Keep secrets out of chat, command history, output and logs. Never commit personal data, environment files or credentials. Keep demo login disabled. Follow the guide for my host. Verify sign-in protection, unauthenticated API access, language switching and persistence across restarts. Return my site URL, results and shutdown steps. Explain anything you couldn’t complete.

What a coding assistant can do depends on its tools and account access. Check the database and deployment target yourself. You can give it a platform, project name and optional domain without pasting passwords or connection strings into chat.

## Local demo

Install Git and Node.js 24. Run these commands from the project root.

~~~sh
npm ci
npm run demo
~~~

Open the URL after **Open Context Home**. For Chinese examples, run `npm run demo:zh`. Switch languages in the top bar or Settings. Your browser remembers the choice and saved entries keep their original text.

Each run uses a random loopback port, temporary credentials and an in-memory database. Four [scripts](../scripts/demo-agents.mjs) call the local API. Hermes adds three events directly. Each of the other assistants proposes one. No model runs. Press `Ctrl+C` to discard the demo, including uploaded files.

Anyone who can reach this demo can sign in for up to 12 hours. Use fictional data only. Never tunnel or publish the demo port, run it from a checkout with private material or set demo flags on a deployment.

## Prepare a database

Both hosts need Git, Node.js 24, npm, the PostgreSQL client [psql](https://www.postgresql.org/docs/current/app-psql.html) and a [Neon account](https://neon.com/docs/get-started/signing-up). Start from a clean, private checkout. Run commands from its root. Install dependencies and run the [local checks](#local-checks) first.

1. **Create an empty database.** Select the branch and database in Neon. Open **Connect**, disable pooling and use a direct connection. Note the database name and first hostname component. For example, `ep-example.region.aws.neon.tech` starts with `ep-example`. [Neon connections](https://neon.com/docs/connect/connect-from-any-app)
2. **Create a runtime role.** In the SQL editor, sign in as the database owner and create an ordinary login role. Connect to the new database as its owner in `psql`. Use the interactive `\password context_home_runtime` command to set a random password. Keep administrative credentials out of the web app. [Neon roles](https://neon.com/docs/manage/roles)

~~~sql
CREATE ROLE context_home_runtime LOGIN;
~~~

3. **Initialize the tables.** Use a secrets manager to supply `MIGRATION_DATABASE_URL`, `HOME_DB_ENDPOINT` and `HOME_DB_NAME` to the migration process only. The first is the owner’s direct URL without an explicit port. Keep only `sslmode=require` or `sslmode=verify-full` in the query string. The other two are the first hostname component and the database name. Verify the target, then run this command. It reads process variables only and ignores environment files.

~~~sh
npm run db:migrate
~~~

4. **Grant the runtime role access.** Run this SQL as the owner in that same new database. This example assumes the default `public` schema. Before later migrations, back up your database and review grants for new tables.

~~~sql
GRANT USAGE ON SCHEMA public TO context_home_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO context_home_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO context_home_runtime;
REVOKE ALL ON TABLE context_home_migrations FROM context_home_runtime;
REVOKE INSERT, UPDATE, DELETE ON TABLE schedule_import FROM context_home_runtime;
~~~

## Website settings

| Variable | Value |
| --- | --- |
| `OWNER_PASSWORD` | Your site password. We suggest a unique random password of 24–64 characters. |
| `SESSION_SECRET` | Independent random signing material, at least 32 characters. |
| `DATABASE_URL` | Direct Neon connection URL with the runtime user, password, database name and TLS enabled. |
| `HOME_DB_ENDPOINT` | First hostname component, as used for the migration. |
| `HOME_DB_NAME` | Exact database name. |
| `HOME_DB_ROLE` | Runtime username, `context_home_runtime` in this example. |
| `SITE_ENVIRONMENT` | Use `production` for your live site. |
| `HOME_DB_ENV` | Same value as `SITE_ENVIRONMENT`. |

The [connection checks](../src/lib/database-config.ts) reject mismatches. Use separate databases and credentials for development, preview and production. To run the site locally with data stored in Neon, put all eight settings into a private `.env.local`, set the last two to `development`, and run `npm run dev` on loopback only.

## Vercel

Create a Vercel account. Docker and a custom domain are optional. Use `npx` to run the Vercel CLI.

~~~sh
npx vercel@latest login
npx vercel@latest link
~~~

1. [Link a new project](https://vercel.com/docs/cli/link) under the intended team. Use the current directory, the Next.js preset and Node.js 24.x. Confirm that the target isn’t linked to another site.
2. In **Settings → Environment Variables**, set the eight values above for **Production**. Enable [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables) so Vercel supplies `VERCEL_ENV=production`. Keep live secrets out of preview deployments.
3. Configure access controls and login rate limits, then [deploy to production](https://vercel.com/docs/cli/deploy). The first deployment may already be reachable online.

~~~sh
npx vercel@latest deploy --prod
~~~

Open the HTTPS address the CLI returns and use the checklist below. Redeploy after changing settings. To shut down, revoke agent keys and disable or remove the project in Vercel. Manage the database separately in Neon.

## Cloudflare

You’ll need a Cloudflare account on [Workers Paid](https://developers.cloudflare.com/containers/platform/pricing/) and a running Docker engine. [Cloudflare Containers](https://developers.cloudflare.com/containers/get-started/) runs the full Node.js website. The repository includes a [Dockerfile](../Dockerfile), a [Worker](../deploy/cloudflare/worker.mjs) and [Wrangler settings](../deploy/cloudflare/wrangler.json).

1. Install the pinned Wrangler version and sign in. Check the account and change `name` in the configuration to an unused Worker name. Enable the account’s `workers.dev` subdomain.

~~~sh
npm ci --prefix deploy/cloudflare
npm --prefix deploy/cloudflare run cf -- login
npm --prefix deploy/cloudflare run cf -- whoami
npm --prefix deploy/cloudflare run cf -- deploy --dry-run
~~~

2. Use a password manager to create an owner-readable temporary JSON file outside the project. Use the **first six settings** from the table as keys and strings as values. The Worker sets the last two production settings. It forwards only the website settings to the container. Never include migration credentials.
3. Review cost, access controls and login rate limits. Replace the absolute path below with the file’s location. Run the [deployment command](https://developers.cloudflare.com/workers/wrangler/commands/workers/) and remove the temporary file afterward.

~~~sh
npm --prefix deploy/cloudflare run cf -- deploy --secrets-file /absolute/private/path/runtime.json
~~~

Open the HTTPS address Wrangler returns. The container stops after roughly ten idle minutes. The next visit may take a moment to start. Records and files stay in Neon. To shut down, revoke agent keys, disable the Worker and review associated container billing in Cloudflare.

## Check your deployment

- Visit the home page in a private browser window. Expect a login redirect, 404 from `/api/dev-login` and 401 from `/api/v1/access` without a key. A perimeter access policy may intercept these first.
- Sign in, change languages and add a fictional event. Refresh, sign in again and verify the event remains after a restart or redeploy. Delete the test entry.
- Create a test agent limited to today’s schedule. Preview its permissions, inspect a real request and revoke the key. Confirm subsequent requests fail. Cloud clients also need to pass any perimeter access controls.
- Use HTTPS, limit login attempts and avoid caching private responses. The built-in delay on failed logins is limited. This project has not had an independent security audit.
- Password sessions last 400 days and renew on eligible visits at most once a day. Signing out clears only this browser. Rotate `SESSION_SECRET` to invalidate browser sessions. Revoke agent keys separately.
- [Files](../src/lib/private-files.ts) accepts PDF, JPG, PNG and TXT up to 3 MiB each. Files are stored in the database without end-to-end encryption. Review database, backup and recipient access first. Keep personal documents out of Git. Anyone with source access can read [Notes](../src/content/notes.ts) and source-managed [Career activities](../src/content/career.ts).
- The calendar uses Hong Kong time. Context Home doesn’t sync external accounts, send notifications or make payments. [Review agent permissions](agent-api.md).

## Local checks

~~~sh
npm run check
npm run test:core
npm run test:routes
~~~

These check the build, exercise permissions in memory and test a production server on loopback. No real credentials or hosted database are needed. Local checks do not deploy to either provider.
