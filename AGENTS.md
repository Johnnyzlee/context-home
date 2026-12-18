<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Working on Context Home

Use fictional records in demos, tests, screenshots and documentation. Keep personal data, credentials and database exports out of the repository. Run the local demo only in a clean checkout.

Check Owner access on the server for both pages and data operations. Keep agent keys and permissions separate from browser sessions. Test permission changes through the API and the Owner preview. New collections should start with no grants.

Run `npm run check`, `npm run test:core` and `npm run test:routes` in that order. These checks need no hosted database.
