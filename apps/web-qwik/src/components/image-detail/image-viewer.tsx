import type { NoSerialize, Signal } from "@qwik.dev/core";
import type { ImageResult } from "client-graphql/snippets";
import { component$, noSerialize, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import { useLocation, useNavigate } from "@qwik.dev/router";
import styles from "client-css/m/imagepage.module.css";
import { urqlClient } from "client-graphql";
import { loadNextImages } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import ChevronLeft from "~icons/lucide/chevron-left";
import ChevronRight from "~icons/lucide/chevron-right";
import { StatusBar } from "../status-bar";

export const ImageViewer = component$<{ image: Readonly<Signal<ImageResult["image"]>> }>(({ image }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const controller = useSignal<NoSerialize<ReturnType<typeof createImageNavigation>>>();
  const progress = useSignal<ReturnType<ReturnType<typeof createImageNavigation>["getState"]>>();
  const picture = useSignal<HTMLImageElement>();

  useVisibleTask$(({ cleanup }) => {
    const navigation = createImageNavigation(
      () => Number(location.params.id),
      (id) => {
        const path = `/${id}`;
        // Keep the gallery snapshot on this entry while the router loads the next image.
        window.history.replaceState(window.history.state, "", path);
        return navigate(path, { type: "popstate", scroll: false });
      },
      loadNextImages(urqlClient),
    );
    controller.value = noSerialize(navigation);
    const update = () => {
      progress.value = navigation.getState();
    };
    const unsubscribe = navigation.subscribe(update);
    update();
    window.addEventListener("keydown", navigation.keydown);
    cleanup(() => {
      window.removeEventListener("keydown", navigation.keydown);
      unsubscribe();
      navigation.dispose();
    });
  }, { strategy: "document-ready" });

  useVisibleTask$(({ track }) => {
    const id = track(image)?.id;
    const element = track(picture);
    const navigation = track(controller);
    if (id && element?.complete)
      navigation?.imageLoaded(id, element);
  });

  const current = image.value;
  if (!current)
    return null;

  return (
    <>
      <div class={styles.viewer} data-image-id={current.id} aria-busy={progress.value ? progress.value.loading : undefined}>
        <div class={styles["image-action"]}>
          <img
            ref={picture}
            alt={current.title ?? current.filename}
            class={styles.image}
            height={current.height}
            width={current.width}
            src={`/img/${encodeURIComponent(current.filename)}`}
            onLoad$={(_, element) => controller.value?.imageLoaded(current.id, element)}
            onError$={() => controller.value?.imageSettled(current.id)}
          />
          {progress.value?.canNext && <button class={styles["image-next"]} type="button" aria-label="Next image" data-direction="next" onClick$={() => controller.value?.next()} />}
        </div>
        {progress.value?.canPrevious && <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick$={() => controller.value?.previous()}><ChevronLeft aria-hidden="true" width="24" height="24" /></button>}
        {progress.value?.canNext && <button type="button" aria-label="Next image" data-direction="next" data-side-control="next" onClick$={() => controller.value?.next()}><ChevronRight aria-hidden="true" width="24" height="24" /></button>}
        <span role="status">{progress.value?.error}</span>
      </div>
      <StatusBar loading={progress.value?.loading || progress.value?.pendingImageId === Number(current.id)} />
    </>
  );
});
