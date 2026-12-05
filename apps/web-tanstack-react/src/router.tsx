import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { hasGallerySnapshot } from "client-virtual";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const router = createTanStackRouter({
    routeTree,
    // The gallery restores a card after layout; a router pixel offset can override it.
    scrollRestoration: ({ location }) => location.pathname !== "/" || !hasGallerySnapshot(),
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  return router;
};

declare module "@tanstack/react-router" {
  /* @ts-expect-error TODO take a deeper look */
  type Register = {
    router: ReturnType<typeof getRouter>;
  };
}
