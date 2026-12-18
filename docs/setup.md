# Running Context Home

**English** · [简体中文](setup.zh-CN.md)　 / 　[Home](../README.md) · [Tour](tour.md) · [Agent API](agent-api.md)

For a first look, use the [local demo](../README.md#try-the-demo). This project is a single-owner personal workspace. The repository contains fictional examples. Keep a real instance, its source-managed content and its database private.

## Local demo

Use Node.js 24 and a clean checkout. Run `npm ci` and `npm run demo`. Wait for **Open Context Home** and open the printed URL. A random loopback port keeps the server local. The shortcut creates a signed Owner session that lasts up to 12 hours.

Each start creates temporary credentials and runs the SQL migrations in an in-memory PGlite database. The launcher explicitly clears the runtime database URL. Four [scripted clients](../scripts/demo-agents.mjs) read through the Agent API, and three submit requests for review. No model runs. Restart to reset the database, agent keys and decisions. Browser appearance preferences and development caches may outlive the process.

Anyone who can reach the local demo can enter it. Do not use personal data, expose its port, or run it inside a checkout containing private Notes, Files or Career material. Never set demo flags in an environment file or deployment. Normal development and production do not offer the shortcut.

## A persistent private workspace

The persistent adapter uses Neon Postgres. The following setup is independent of the demo. The local tests exercise the schema and access policies in memory. They do not provision or verify a hosted service.

1. Make a private checkout. Install all dependencies with `npm ci`. Create a dedicated empty Neon database with separate migration and runtime roles.
2. For the **migration process only**, supply `MIGRATION_DATABASE_URL`, `HOME_DB_ENDPOINT` and `HOME_DB_NAME` as exported process variables via your secret manager. The first must be a direct Neon Postgres URL for the schema owner, with no explicit port and only `sslmode=require` or `sslmode=verify-full` in the query. Use the direct hostname’s first component as the endpoint. Check the target before proceeding.
3. Run `npm run db:migrate`. This command reads no environment files. It applies ordered migrations in a transaction, records checksums and initializes an empty Schedule. A populated schema without the expected ledger is refused. Keep the migration role out of the web process. Back up persistent data before subsequent migrations.
4. Grant the runtime role access to the application schema, tables and sequences. For an empty dedicated database using the default schema, the following is an example. Substitute the actual runtime role, run as the schema owner, and review grants again when adding tables.

   ```sql
   GRANT USAGE ON SCHEMA public TO context_home_runtime;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO context_home_runtime;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO context_home_runtime;
   REVOKE ALL ON TABLE context_home_migrations FROM context_home_runtime;
   REVOKE INSERT, UPDATE, DELETE ON TABLE schedule_import FROM context_home_runtime;
   ```

5. Set the runtime variables below in a private `.env.local` for development or the server’s secret settings. Run `npm run dev` on loopback. Open the printed address and sign in with the Owner password.

| Runtime variable | Value to supply |
| --- | --- |
| `OWNER_PASSWORD` | A unique random password of 16 to 256 characters. |
| `SESSION_SECRET` | Independent random signing material of at least 32 characters. |
| `SITE_ENVIRONMENT` | Use `development` locally. Hosted modes are `preview` and `production`. Production requires the matching Vercel production environment. |
| `DATABASE_URL` | The runtime role’s Neon Postgres URL with password and database name. |
| `HOME_DB_ENV` | Must equal `SITE_ENVIRONMENT`. |
| `HOME_DB_ENDPOINT` | First hostname component of the direct endpoint, without a pooler suffix. |
| `HOME_DB_NAME` | Exact database name. |
| `HOME_DB_ROLE` | Exact runtime username. |

The [connection checks](../src/lib/database-config.ts) reject mismatches. Use separate databases, credentials and signing material per environment. Do not expose the development server publicly. A production build uses secure cookies and requires HTTPS for browser use. Configure perimeter protection and login rate limiting before any internet exposure. The built-in failed-login delay is limited.

### Content and session boundaries

- The Owner signs in through the browser. Password sessions last 400 days and renew on eligible page visits after 24 hours. Signing out clears only that browser’s cookie. Rotate the signing secret to invalidate outstanding browser sessions. Agent keys must be revoked independently.
- [Notes](../src/content/notes.ts) use trusted MDX. [Files](../src/content/files.ts) lists metadata only. [Career](../src/content/career.ts) includes optional source-managed records. A web login cannot conceal files from someone with repository access. Never commit personal content to a public repository or serve private documents from a public directory.
- The local demo uses [sample data](../src/lib/demo.ts), a demo-only Career event and sample Files metadata. A normal workspace starts without those records. The sample field guide in Notes is part of the source.
- Dates for planning and activity reports use the Hong Kong calendar. Radar additionally preserves its own milestone time zones. Calendar entries, wallet records and reminders do not contact external services or send notifications.
- Review [agent permissions and limits](agent-api.md) before sharing any data. This is a personal project with no independent security audit.

## Verification

Run these in a clean checkout with dependencies installed. No hosted credentials are needed.

```sh
npm run check
npm run test:core
npm run test:routes
```

The first runs lint, type generation, TypeScript and a production build. The second checks application behavior, including migrations, synthetic agent requests, approval replay and session boundaries. The last runs the built server on loopback with synthetic credentials and no database. Run the build before route checks.
