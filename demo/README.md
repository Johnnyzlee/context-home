# Context Home in the browser

[Try it in English](https://johnnyzlee.github.io/context-home/?lang=en) · [简体中文](https://johnnyzlee.github.io/context-home/?lang=zh-CN) · [Project](../README.md)

This static preview lets visitors try the workspace without an account. Approve a suggestion on Overview, inspect the calendar as another assistant, adjust permissions, or share a sample text file. Each page creates its own in-memory workspace. Reset and reload both discard edits.

The preview illustrates the access rules with fictional records. Everything in the sample workspace is available to the browser. There are no real credentials, provider integrations, external models or database connections. The preview uses no cookies or browser storage for workspace data. Do not put private information in it.

For server-side authorization, the HTTP API, persistent storage setup and full editing tools, see the [local demo](../README.md#try-the-demo) and [private setup guide](../docs/setup.md).

## Build the static preview

From the project root with Node.js 24 and npm installed, run

~~~sh
npm ci
npm run build:demo
~~~

Serve only `out/demo/` over HTTPS or on localhost. For example, with Python 3 installed, run

~~~sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory out/demo
~~~

The [builder](../scripts/build-demo.mjs) bundles the React UI, local examples, shared fictional fixtures and calendar validation. It checks the bundle inputs and includes third-party license notices in the output. Only the generated site is published on the `gh-pages` branch. The Next.js app, development login and private API never run on Pages.

Run `node --test scripts/tests/browser-demo.test.mjs` to check workspace isolation, calendar projections, approvals and file grants.
