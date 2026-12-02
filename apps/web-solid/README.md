# Solid web app

The Solid 2 frontend uses the Vite plugin for server rendering and hydration. Routes in `src/routes` serve both pages and HTTP endpoints, including `/graphql`, `/img/:filename`, and image downloads.

From the workspace root:

```sh
pnpm install
pnpm exec turbo run build --filter=web-solid
pnpm --filter web-solid dev
```

The dev server listens on port 3000. Use the shared PostgreSQL database and set `IMG_FOLDER` to the absolute path to the image directory. For production, run `pnpm --filter web-solid start` after building; the server applies database migrations before listening and supports `HOST` and `PORT`.
