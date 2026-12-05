import type { ImageExt } from "models";
import type { Component } from "solid-js";
import styles from "client-css/m/gallery.module.scss";
import { emptyLayout, GalleryVirtualizer, restoreGalleryScroll } from "client-virtual";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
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
      const index = images().findIndex(image => String(image.id) === saved.id);
      if (index >= 0) {
        return restoreGalleryScroll(virtualizer, index);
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

  const [endDiv, setEndDiv] = createSignal<HTMLDivElement>();

  createEffect(() => [
    endDiv(),
    fetching(),
    images().length,
  ] as const, ([element, loading]) => {
    if (!element || loading) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        fetchMore();
      }
    }, { rootMargin: "500px" });
    observer.observe(element);
    return () => observer.disconnect();
  });

  return (
    <>

      <div class={styles.gallery} ref={setGallery} style={{ height: `${layout().height}px` }}>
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
                <ImageCard image={card().image} onOpen={event => saveScroll(virtualizer.captureAnchor(event))} />
              </div>
            );
          }}
        </For>
      </div>

      <div class={styles.sentinel} ref={element => setEndDiv(element)} />

      <Show when={error()}>
        <ErrorMessage error={error()} title={error()?.name} />
      </Show>

      <StatusBar error={!!error()} fetching={fetching()} />
    </>
  );
};

export default Gallery;
