export const canTransitionImage = () => typeof document.startViewTransition === "function"
  && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let pendingImage: { id: number; ready: () => void } | undefined;

export const detailImageLoaded = (id: string | number, image: HTMLImageElement) => {
  const pending = pendingImage?.id === Number(id)
    ? pendingImage
    : undefined;
  const behavior = pending ? "instant" : "smooth";
  image.scrollIntoView({ behavior, block: "center" });
  pending?.ready();
};

export const transitionImage = async (id: number, navigate: () => Promise<void>) => {
  const root = document.documentElement;
  root.classList.add("detail-image-transition");
  const transition = document.startViewTransition(async () => {
    // Keep the rendering pause short if the router or the detail query needs the network.
    const deadline = AbortSignal.timeout(150);
    let ready!: () => void;
    const loaded = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const pending = { id, ready };
    pendingImage = pending;
    const clearPending = () => {
      if (pendingImage === pending) {
        pendingImage = undefined;
      }
    };
    const skip = () => {
      clearPending();
      transition.skipTransition();
      ready();
    };
    deadline.addEventListener("abort", skip, { once: true });
    try {
      await navigate();
      // The detail component's load handler centers the image before releasing the snapshot.
      await loaded;
    } finally {
      clearPending();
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
