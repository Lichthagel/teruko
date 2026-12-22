# Web E2E Tests

This package runs the shared Playwright suite against the four web frontends:

- `web-nuxt`
- `web-solid`
- `web-svelte`
- `web-tanstack-react`

The test target builds the applications first, starts their production server
outputs with Bun on separate ports, and prepares the local PostgreSQL database with
migrations and seed data.
Each run generates its image fixtures in a fresh temporary directory shared by
the four servers. It does not use or modify the caller's `IMG_FOLDER`.

Run the full suite with (Turborepo builds all four applications first):

```sh
bun run turbo run test --filter=web-e2e
```

Install Chromium and Firefox once when setting up a new environment:

```sh
bun --bun run --cwd tests/web-e2e playwright install chromium firefox
```

Run an individual frontend project with:

```sh
bun --bun run --cwd tests/web-e2e playwright test --project=web-svelte-chromium
```

Firefox projects use names such as `web-svelte-firefox`. Playwright's bundled
Firefox is used so the suite tracks the latest version supported by the pinned
Playwright release.

PostgreSQL must be available at the default `DATABASE_URL`, unless a different
connection is supplied through the environment.

The Nuxt endpoint and detail tests run against the production output. Its
homepage gallery tests are currently skipped because the Nuxt production SPA
does not hydrate that route reliably with the current framework version.
