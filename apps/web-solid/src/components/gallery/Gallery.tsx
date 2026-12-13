import type { ImageExt } from "models";
import type { Component } from "solid-js";
import styles from "client-css/m/gallery.module.css";
import { captureGalleryAnchor, emptyLayout, GalleryVirtualizer, isNearGalleryEnd, restoreGalleryScroll } from "client-virtual";
import { createEffect, createMemo, createSignal, For, Show, untrack } from "solid-js";
import { useImages } from "../../hooks/useImages";
import { sort, tags } from "../../utils/filters";
import ErrorMessage from "../status/ErrorMessage";
import { StatusBar } from "../status/StatusBar";
import { ImageCard } from "./ImageCard";

const Gallery: Component = () => {
  const { images, fetching, error, fetchMore, anchor, saveScroll } = useImages(tags, sort);
  const [layout, setLayout] = createSignal({ ...emptyLayout, images: [] as readonly ImageExt[] });
  const virtualizer = new GalleryVirtualizer<ImageExt>((layout, images) => setLayout({ ...layout, images }));
  const [gallery, setGallery] = createSignal<HTMLDivElement>();

  createEffect(gallery, element => element
    ? virtualizer.mount(element)
    : undefined);
  createEffect(() => [
    images(),
    anchor()?.top ?? 0,
  ] as const, ([value, padding]) => virtualizer.setImages(value, padding));
  createEffect(() => [
    gallery(),
    anchor(),
  ] as const, ([element, saved]) => {
    if (element && saved) {
      // Capture the restored page once; later pagination should not restart scrolling.
      const index = untrack(images).findIndex(image => String(image.id) === saved.id);
      if (index >= 0) {
        return restoreGalleryScroll(virtualizer, index, saved.top);
      }
    }
  });

  const visibleCards = createMemo(() => {
    const { images: currentImages, items } = layout();
    return items.flatMap((item) => {
      const image = currentImages[item.index];
      return image?.id === item.key
        ? [
            { item, image },
          ]
        : [];
    });
  });

  createEffect(() => [
    layout(),
    fetching(),
  ] as const, ([current, loading]) => {
    if (!loading && isNearGalleryEnd(current.items.at(-1)?.index, current.images.length, current.columns)) {
      // Start the request outside the effect that observes its loading state.
      const frame = requestAnimationFrame(fetchMore);
      return () => cancelAnimationFrame(frame);
    }
  });

  return (
    <>

      <div class={styles.gallery} ref={setGallery} style={{ height: `${layout().height}px` }} data-gallery data-gallery-count={layout().images.length}>
        <For each={visibleCards()} keyed={card => card.image.id}>
          {(card) => {
            const [element, setElement] = createSignal<HTMLDivElement>();
            createEffect(() => [
              element(),
              card().item.index,
            ] as const, ([node]) => {
              if (node) {
                virtualizer.measureElement(node);
              }
            });
            return (
              <div
                class={styles["virtual-item"]}
                data-index={card().item.index}
                data-image-id={card().image.id}
                ref={setElement}
                style={{
                  width: `calc(${100 / layout().columns}% - ${layout().gap * (layout().columns - 1) / layout().columns}px)`,
                  left: `calc(${card().item.lane * 100 / layout().columns}% + ${card().item.lane * layout().gap / layout().columns}px)`,
                  transform: `translateY(${card().item.start - layout().scrollMargin}px)`,
                }}
              >
                <ImageCard image={card().image} onOpen={event => saveScroll(captureGalleryAnchor(event))} />
              </div>
            );
          }}
        </For>
      </div>

      <Show when={error()}>
        <ErrorMessage error={error()} title={error()?.name} />
      </Show>

      <StatusBar error={!!error()} fetching={fetching()} />
    </>
  );
};

export default Gallery;
