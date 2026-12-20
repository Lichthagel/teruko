# AGENTS.md

Bun + Turborepo monorepo. Use Bun for package management, workspace scripts, and production web servers. The Bun version is pinned in `package.json`. `bunfig.toml` selects the hoisted linker and runs Node-shebang tools under Bun for commands launched from the workspace root.

## Commands

- Install: `bun install` (run after workspace or dependency changes).
- Build everything: `bun run build` (runs `turbo run build`; respects the workspace graph and builds dependencies first).
- Build/test one project: `bun run turbo run <target> --filter=<project>` (e.g. `bun run turbo run build --filter=web-svelte`). For scripts without Turbo-specific orchestration, use `bun run --filter <project> <script>`.
  - Project names are the package `name` fields in each `apps/*` / `packages/*` `package.json`.
- Lint (root, whole repo): `bun run lint` → `eslint .`. Individual projects with a lint script can be linted with `bun run turbo run lint --filter=<project>`.
- No top-level `test` script — verify via `build` + `lint` + per-app typechecks. End-to-end tests live in `tests/web-e2e` and run with `bun run turbo run test --filter=web-e2e`; Turbo builds the four applications first. The tests require PostgreSQL and automatically migrate and seed the database.

## CI / pre-commit

- `.github/workflows/ci.yml` runs `bun install --frozen-lockfile` → `bun run build` → `bun run lint` → `bun run check`. Match this order locally.
- Pre-commit runs `lint-staged` (eslint with `--max-warnings=0`) over staged files. Keep commits lint-clean.

## Structure

- `apps/` — 5 web frontends, each a different framework: `web-nuxt` (Nuxt), `web-solid` (Solid 2), `web-svelte` (SvelteKit), `web-tanstack-react` (TanStack Start/React), `userscript` (Vite + `vite-plugin-monkey`, browser userscript). The first four all consume the shared GraphQL layer.
- `tests/web-e2e/` — shared Playwright suite for the four `web-*` applications.
- `packages/` — shared libs: `server-graphql` (Pothos + graphql-yoga schema), `server-db` (Drizzle ORM), `server-env` (env loading), `models`, `services` (bsky/pixiv integrations), `client-graphql`, `client-css`, `tsconfig` (shared base configs).

## Framework / toolchain quirks

- ESLint uses `@antfu/eslint-config` with **double quotes** and **semicolons** (override of antfu defaults) and `func-style: expression` + `consistent-type-definitions: type`. Don't reformat to single quotes. TypeScript rule `ts/no-redeclare` and `ts/no-use-before-define` are turned off.
- `web-tanstack-react` uses `@tanstack/router-plugin`: `src/routeTree.gen.ts` is **generated** — do not edit it by hand; regenerate via the app's build/dev (`bun run turbo run build --filter=web-tanstack-react` or its dev server).
- Workspace scripts that call `tsrs` use `--fast`. Fast mode keeps the configured type-checking options, but it can add or suppress diagnostics in edge cases involving recursive types or instantiation limits. To compare with default mode, rerun the same compiler command with `--fast false` in place of `--fast`.
- `userscript` runs `tsrs --fast` before the Vite build (no framework dev server). Uses `vite-plugin-monkey` for building the userscript.
- `server-graphql` marks `./dist/schema/**` as side-effects and uses `#lib/*` / `#schema/*` subpath imports — keep the `dist` build outputs intact.

## Env / runtime prerequisites

- `server-env` reads environment variables from `process.env`. For local development, pass an env file through Bun's `--env-file` option if needed. Server packages (`server-db`, `server-graphql`) require **PostgreSQL**. The devcontainer (`.devcontainer/`) spins up a `postgres:latest` service (`postgres`/`postgres`/`postgres`). Without it, server-side code has no DB.
- Default `DATABASE_URL`: `postgresql://postgres:postgres@localhost:5432/postgres`. `IMG_FOLDER` defaults to `./data`. `.env` is gitignored.
- `server-db` uses Drizzle; migrations live in `packages/server-db/drizzle/` (via `drizzle.config.ts`). Use `drizzle-kit` for schema/migration changes.
- `graphql.config.yml` points at `localhost:3000/graphql` and `localhost:5173/graphql` — run a dev server before using GraphQL tooling.

## Per-project config notes

- Content mapper checks need Node.js 20.16+ for their subprocesses. Run `bun run check` from the root or directly from `apps/web-nuxt` or `apps/web-svelte`. Svelte's `check` and `check:watch` both use the content mapper. Avoid `--bun` and root-level `bun run --filter`, which redirect the mapper subprocesses to Bun.
- Both mapper checks use `tsrs`. Nuxt also installs TypeScript 7.1 locally because the Vue mapper resolves its compiler API from the `typescript` package.
- Turborepo caches `build`/`lint`; `dev` and `clean` are uncached. `build` depends on `^build` (upstream deps built first), with `dist`, `.output`, `.svelte-kit`, `.nuxt`, and `build` artifacts cached.
- The root `package.json` defines the workspace globs and the shared `workspaces.catalog`. Update shared dependency versions in the catalog and commit the regenerated `bun.lock`.
