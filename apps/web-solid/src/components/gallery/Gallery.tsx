import type { ImageSort } from "models";
import type { Component } from "solid-js";
import styles from "client-css/m/gallery.module.scss";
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

  const [endDiv, setEndDiv] = createSignal<HTMLDivElement>();

  createEffect(endDiv, (element) => {
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        fetchMore();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  return (
    <>

      <div class={styles.gallery}>
        <For each={images()}>
          {image => (
            <ImageCard image={image} />
          )}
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
