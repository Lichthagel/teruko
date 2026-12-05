<script lang="ts">
  import type { ImageSort } from "models";
  import type { Action } from "svelte/action";
  import { createWindowVirtualizer } from "@tanstack/svelte-virtual";
  import styles from "client-css/m/gallery.module.scss";
  import { captureGalleryAnchor, estimateCardSize, initialGeometry, observeGallery, restoreGalleryScroll } from "client-virtual";
  import { untrack } from "svelte";
  import { get } from "svelte/store";
  import StatusBar from "#lib/components/status/StatusBar.svelte";
  import { useImages } from "#lib/images.svelte.js";
  import ImageCard from "./ImageCard.svelte";
  import ErrorMessage from "./status/ErrorMessage.svelte";

  type Props = {
    tags?: readonly string[];
    sort?: ImageSort;
  };

  const { tags = [], sort = "NEWEST" }: Props = $props();

  const result = useImages(() => tags, () => sort);
  let geometry = $state(initialGeometry);
  const virtualizer = createWindowVirtualizer<HTMLElement>({
    count: 0,
    estimateSize: () => 300,
  });
  $effect(() => {
    const images = result.images;
    const current = geometry;
    const scrollPaddingStart = result.anchor?.top ?? 0;
    untrack(() => get(virtualizer).setOptions({
      count: images.length,
      estimateSize: index => estimateCardSize(images[index], current),
      getItemKey: index => images[index]?.id ?? index,
      lanes: current.columns,
      gap: current.gap,
      scrollMargin: current.scrollMargin,
      scrollPaddingStart,
      overscan: 3,
      useAnimationFrameWithResizeObserver: true,
    }));
  });

  const galleryAction: Action = node => ({
    destroy: observeGallery(node, (value) => {
      if (geometry.width !== value.width || geometry.columns !== value.columns) {
        get(virtualizer).measure();
      }
      geometry = value;
    }),
  });
  const measureAction: Action = (node) => {
    get(virtualizer).measureElement(node);
    return {
      destroy: () => get(virtualizer).measureElement(null),
    };
  };

  const restoreIndex = $derived(result.anchor
    ? result.images.findIndex(image => String(image.id) === result.anchor?.id)
    : -1);
  const layoutReady = $derived(geometry.width > 0);
  $effect(() => {
    if (layoutReady && restoreIndex >= 0) {
      return untrack(() => restoreGalleryScroll(get(virtualizer), restoreIndex));
    }
  });

  const endAction: Action<HTMLElement, boolean> = (node) => {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0] && entries[0].isIntersecting) {
        result.fetchMore();
      }
    }, { rootMargin: "500px" });

    observer.observe(node);

    return {
      update(fetching) {
        observer.disconnect();
        if (!fetching) {
          observer.observe(node);
        }
      },
      destroy() {
        observer.disconnect();
      },
    };
  };
</script>

{#if result.images}
  <div class={styles.gallery} style:height="{$virtualizer.getTotalSize()}px" use:galleryAction>
    {#each $virtualizer.getVirtualItems() as item (item.key)}
      <div
        class={styles["virtual-item"]}
        data-index={item.index}
        data-image-id={item.key}
        style:width="calc({100 / geometry.columns}% - {geometry.gap * (geometry.columns - 1) / geometry.columns}px)"
        style:left="calc({item.lane * 100 / geometry.columns}% + {item.lane * geometry.gap / geometry.columns}px)"
        style:transform="translateY({item.start - geometry.scrollMargin}px)"
        use:measureAction
      >
        <ImageCard image={result.images[item.index]!} onOpen={event => result.saveScroll(captureGalleryAnchor(event, $virtualizer))} />
      </div>
    {/each}
  </div>
  <div class={styles.sentinel} use:endAction={result.fetching}></div>
{/if}

{#if result.error}
  <ErrorMessage error={result.error} title={result.error.name}></ErrorMessage>
{/if}

<StatusBar error={!!result.error} fetching={result.fetching}></StatusBar>
