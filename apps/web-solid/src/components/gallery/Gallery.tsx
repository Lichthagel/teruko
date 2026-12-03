import type { ImageSort } from "models";
import type { Component } from "solid-js";
import { observeWindowOffset, observeWindowRect, Virtualizer, windowScroll } from "@tanstack/virtual-core";
import styles from "client-css/m/gallery.module.scss";
import { galleryState, initialGalleryLayout, virtualCardStyle, virtualGalleryOptions, watchGallery } from "client-graphql/gallery";
import { createEffect, createMemo, createSignal, For, Show, untrack } from "solid-js";
import { useImages } from "../../hooks/useImages";
import ErrorMessage from "../status/ErrorMessage";
import { StatusBar } from "../status/StatusBar";
import { ImageCard } from "./ImageCard";

const Gallery: Component<{
  tags: readonly string[];
  sort: ImageSort;
}> = (props) => {
  const { images, fetching, error, fetchMore } = useImages(() => props.tags, () => props.sort);

  const state = untrack(() => galleryState(props.tags, props.sort));
  const [layout, setLayout] = createSignal(initialGalleryLayout(state));
  const [gallery, setGallery] = createSignal<HTMLDivElement>();
  const [virtualizerVersion, setVirtualizerVersion] = createSignal(0);
  const windowOptions = {
    getScrollElement: () => typeof document !== "undefined"
      ? window
      : null,
    observeElementRect: observeWindowRect,
    observeElementOffset: observeWindowOffset,
    scrollToFn: windowScroll,
  };
  const options = () => ({
    ...virtualGalleryOptions(images(), state, layout()),
    ...windowOptions,
  });
  const virtualizer = new Virtualizer<Window, HTMLDivElement>({
    ...untrack(options),
    onChange: () => setVirtualizerVersion(version => version + 1),
  });

  createEffect(() => options(), (nextOptions) => {
    virtualizer.setOptions({
      ...nextOptions,
      onChange: (instance) => {
        instance._willUpdate();
        setVirtualizerVersion(version => version + 1);
      },
    });
    virtualizer._willUpdate();
    setVirtualizerVersion(version => version + 1);
  });

  const virtualItems = () => {
    virtualizerVersion();
    return virtualizer.getVirtualItems();
  };
  const itemsByKey = createMemo(() => new Map(virtualItems().map(item => [item.key, item])));
  const visibleKeys = createMemo(() => [
    ...itemsByKey().keys(),
  ]);
  const totalSize = () => {
    virtualizerVersion();
    return virtualizer.getTotalSize();
  };

  createEffect(gallery, (element) => {
    if (!element) {
      return;
    }
    const cleanupVirtualizer = virtualizer._didMount();
    virtualizer._willUpdate();
    const dispose = watchGallery(element, state, setLayout, () => virtualizer.takeSnapshot(), (index) => {
      virtualizer.scrollToIndex(index, { align: "start" });
      virtualizer.cancelScroll();
    }, virtualizer.measure);
    return () => {
      dispose();
      cleanupVirtualizer();
    };
  });

  createEffect(
    () => [
      virtualItems().at(-1),
      images().length,
      layout().columns,
      fetching(),
    ] as const,
    ([last, imageCount, columns, isFetching]) => {
      if (last && last.index >= imageCount - columns * 3 && !isFetching) {
        untrack(fetchMore);
      }
    },
  );

  return (
    <>

      <div ref={setGallery} class={styles.gallery} style={{ height: `${totalSize()}px` }} data-gallery data-gallery-count={images().length}>
        <For each={visibleKeys()}>
          {(key) => {
            const item = () => itemsByKey().get(key)!;
            return (
              <div data-index={item().index} ref={element => virtualizer.measureElement(element)} class={styles["virtual-card"]} style={virtualCardStyle(item(), layout())}>
                <ImageCard image={images()[item().index]!} />
              </div>
            );
          }}
        </For>
      </div>

      <div class={styles.sentinel} />

      <Show when={error()}>
        <ErrorMessage error={error()} title={error()?.name} />
      </Show>

      <StatusBar error={!!error()} fetching={fetching()} />
    </>
  );
};

export default Gallery;
