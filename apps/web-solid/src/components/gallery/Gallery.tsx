import type { ImageSort } from "models";
import type { Component } from "solid-js";
import styles from "client-css/m/gallery.module.scss";
import { emptyLayout, GalleryVirtualizer } from "client-virtual";
import { createEffect, createSignal, For, Show } from "solid-js";
import { useImages } from "../../hooks/useImages";
import ErrorMessage from "../status/ErrorMessage";
import { StatusBar } from "../status/StatusBar";
import { ImageCard } from "./ImageCard";

const Gallery: Component<{
  tags: readonly string[];
  sort: ImageSort;
}> = (props) => {
  const { images, fetching, error, fetchMore } = useImages(() => props.tags, () => props.sort);
  const [layout, setLayout] = createSignal(emptyLayout);
  const virtualizer = new GalleryVirtualizer(setLayout);
  const [gallery, setGallery] = createSignal<HTMLDivElement>();

  createEffect(gallery, element => element
    ? virtualizer.mount(element)
    : undefined);
  createEffect(images, value => virtualizer.setImages(value));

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
        <For each={layout().items.map(item => item.index)}>
          {(index) => {
            const item = () => layout().items.find(item => item.index === index);
            return (
              <div
                class={styles["virtual-item"]}
                data-index={index}
                ref={virtualizer.measureElement}
                style={{
                  width: `calc(${100 / layout().columns}% - ${layout().gap * (layout().columns - 1) / layout().columns}px)`,
                  left: `calc(${(item()?.lane ?? 0) * 100 / layout().columns}% + ${(item()?.lane ?? 0) * layout().gap / layout().columns}px)`,
                  transform: `translateY(${(item()?.start ?? 0) - layout().scrollMargin}px)`,
                }}
              >
                <ImageCard image={images()[index]!} />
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
