export const canTransitionImage = () => typeof document.startViewTransition === "function"
  && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const transitionImage = async (id: number, navigate: () => Promise<void>) => {
  const root = document.documentElement;
  root.classList.add("detail-image-transition");
  const transition = document.startViewTransition(async () => {
    // Keep the rendering pause short if the router or the detail query needs the network.
    const deadline = AbortSignal.timeout(150);
    const skip = () => transition.skipTransition();
    deadline.addEventListener("abort", skip, { once: true });
    try {
      await navigate();
      // Router completion can precede the detail image's DOM commit.
      const selector = `[data-image-id="${id}"][aria-busy] img`;
      const getImage = () => document.querySelector<HTMLImageElement>(selector);
      const isRendered = () => !!getImage()?.naturalWidth;
      if (!deadline.aborted && !isRendered()) {
        await new Promise<void>((resolve) => {
          const finish = () => {
            observer.disconnect();
            document.removeEventListener("load", check, true);
            deadline.removeEventListener("abort", finish);
            resolve();
          };
          const check = () => {
            if (isRendered()) {
              finish();
            }
          };
          const observer = new MutationObserver(check);
          document.addEventListener("load", check, true);
          deadline.addEventListener("abort", finish, { once: true });
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["data-image-id"],
          });
        });
      }
      // Center the incoming image before the browser captures its snapshot.
      getImage()?.scrollIntoView({ behavior: "instant", block: "center" });
    } finally {
      deadline.removeEventListener("abort", skip);
    }
  });

  // Keep the scope while the snapshots are in use. A second move can interrupt the animation.
  void transition.finished.catch(() => {}).then(() => {
    if (activeTransition === transition) {
      activeTransition = undefined;
      root.classList.remove("detail-image-transition");
    }
  });
  activeTransition = transition;
  await transition.updateCallbackDone;
};

let activeTransition: ViewTransition | undefined;
