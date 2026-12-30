<script lang="ts">
  import type { ImageSort } from "models";
  import type { Attachment } from "svelte/attachments";
  import { afterNavigate, disableScrollHandling } from "$app/navigation";
  import { createWindowVirtualizer } from "@tanstack/svelte-virtual";
  import styles from "client-css/m/gallery.module.css";
  import { captureGalleryAnchor, cardMeasurementsChanged, estimateCardSize, imageMeasurementsChanged, initialGeometry, isNearGalleryEnd, observeGallery, readGallery, restoreGalleryScroll } from "client-virtual";
  import { onMount, untrack } from "svelte";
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
  let navigationComplete = $state(false);
  onMount(() => {
    // Let the gallery restore its card instead of applying the previous layout's pixel offset.
    if (readGallery(tags, sort)) {
      disableScrollHandling();
    }
  });
  afterNavigate(() => {
    navigationComplete = true;
  });

  let geometry = $state(initialGeometry);
  let previousGeometry = initialGeometry;
  let previousImages = [] as typeof result.images;
  const virtualizer = createWindowVirtualizer<HTMLElement>({
    count: 0,
    estimateSize: () => 300,
  });
  $effect(() => {
    const images = result.images;
    const current = geometry;
    const scrollPaddingStart = result.anchor?.top ?? 0;
    untrack(() => {
      const instance = get(virtualizer);
      instance.setOptions({
        count: images.length,
        estimateSize: index => estimateCardSize(images[index], current),
        getItemKey: index => images[index]?.id ?? index,
        lanes: current.columns,
        gap: current.gap,
        scrollMargin: current.scrollMargin,
        scrollPaddingStart,
        overscan: 3,
        useAnimationFrameWithResizeObserver: true,
      });
      if (cardMeasurementsChanged(previousGeometry, current) || imageMeasurementsChanged(previousImages, images)) {
        instance.measure();
      }
      previousGeometry = current;
      previousImages = images;
    });
  });

  const attachGallery: Attachment<HTMLDivElement> = node => untrack(() => observeGallery(node, value => geometry = value));
  const attachMeasurement: Attachment<HTMLDivElement> = (node) => {
    untrack(() => get(virtualizer).measureElement(node));
    return () => get(virtualizer).measureElement(null);
  };

  const restoreIndex = $derived(result.anchor
    ? result.images.findIndex(image => String(image.id) === result.anchor?.id)
    : -1);
  const layoutReady = $derived(geometry.width > 0);
  $effect(() => {
    if (navigationComplete && layoutReady && restoreIndex >= 0) {
      return untrack(() => restoreGalleryScroll(get(virtualizer), restoreIndex, result.anchor!.top));
    }
  });

  $effect(() => {
    const lastIndex = $virtualizer.getVirtualItems().at(-1)?.index;
    if (!result.fetching && layoutReady && isNearGalleryEnd(lastIndex, result.images.length, geometry.columns)) {
      untrack(result.fetchMore);
    }
  });
</script>

{#if result.images}
  <div class={styles.gallery} style:height="{$virtualizer.getTotalSize()}px" {@attach attachGallery} data-gallery data-gallery-count={result.images.length}>
    {#each $virtualizer.getVirtualItems() as item (item.key)}
      <div
        class={styles["virtual-item"]}
        data-index={item.index}
        data-image-id={item.key}
        style:width="calc({100 / geometry.columns}% - {geometry.gap * (geometry.columns - 1) / geometry.columns}px)"
        style:left="calc({item.lane * 100 / geometry.columns}% + {item.lane * geometry.gap / geometry.columns}px)"
        style:transform="translateY({item.start - geometry.scrollMargin}px)"
        {@attach attachMeasurement}
      >
        <ImageCard image={result.images[item.index]!} onOpen={event => result.saveScroll(captureGalleryAnchor(event))} />
      </div>
    {/each}
  </div>
{/if}

{#if result.error}
  <ErrorMessage error={result.error} title={result.error.name}></ErrorMessage>
{/if}

<StatusBar error={!!result.error} fetching={result.fetching}></StatusBar>
