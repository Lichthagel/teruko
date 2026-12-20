<script setup lang="ts">
import type { ImageSort } from "models";
import type { ComponentPublicInstance } from "#imports";
import { useWindowVirtualizer } from "@tanstack/vue-virtual";
import styles from "client-css/m/gallery.module.css";
import { captureGalleryAnchor, estimateCardSize, imageMeasurementsChanged, initialGeometry, isNearGalleryEnd, observeGallery, restoreGalleryScroll } from "client-virtual";
import { useImages } from "#imports";

const props = defineProps<{
  tags: readonly string[];
  sort: ImageSort;
}>();

const {
  images,
  fetching,
  error,
  stale,
  fetchMore,
  anchor,
  saveScroll,
} = useImages(
  toRef(() => props.tags),
  toRef(() => props.sort),
);

const geometry = shallowRef(initialGeometry);
const gallery = ref<HTMLElement>();
const virtualizer = useWindowVirtualizer<HTMLElement>(computed(() => ({
  count: images.value.length,
  estimateSize: (index: number) => estimateCardSize(images.value[index], geometry.value),
  getItemKey: (index: number) => images.value[index]?.id ?? index,
  lanes: geometry.value.columns,
  gap: geometry.value.gap,
  scrollMargin: geometry.value.scrollMargin,
  scrollPaddingStart: anchor?.top ?? 0,
  overscan: 3,
  useAnimationFrameWithResizeObserver: true,
})));
watch(() => [geometry.value.width, geometry.value.columns, geometry.value.gap], () => virtualizer.value.measure());
let stopObserving: (() => void) | undefined;
let stopRestoring: (() => void) | undefined;
let previousImages = images.value;
watch(images, (nextImages) => {
  if (imageMeasurementsChanged(previousImages, nextImages)) {
    virtualizer.value.measure();
  }
  previousImages = nextImages;
});
onUnmounted(() => {
  stopObserving?.();
  stopRestoring?.();
});
onMounted(() => {
  if (gallery.value) {
    stopObserving = observeGallery(gallery.value, value => geometry.value = value);
    const index = anchor
      ? images.value.findIndex(image => String(image.id) === anchor.id)
      : -1;
    if (anchor && index >= 0) {
      stopRestoring = restoreGalleryScroll(virtualizer.value, index, anchor.top);
    }
  }
});

const onOpen = (event: MouseEvent) => saveScroll(captureGalleryAnchor(event));

const measureItem = (node: Element | ComponentPublicInstance | null) => {
  virtualizer.value.measureElement(node instanceof HTMLElement
    ? node
    : null);
};

watchEffect(() => {
  const lastIndex = virtualizer.value.getVirtualItems().at(-1)?.index;
  if (!fetching.value && geometry.value.width > 0 && isNearGalleryEnd(lastIndex, images.value.length, geometry.value.columns)) {
    fetchMore();
  }
});
</script>

<template>
  <div
    ref="gallery"
    :class="styles.gallery"
    :style="{ height: `${virtualizer.getTotalSize()}px` }"
    data-gallery
  >
    <div
      v-for="item in virtualizer.getVirtualItems()"
      :key="String(item.key)"
      :ref="measureItem"
      :class="styles['virtual-item']"
      :data-index="item.index"
      :data-image-id="item.key"
      :style="{
        width: `calc(${100 / geometry.columns}% - ${geometry.gap * (geometry.columns - 1) / geometry.columns}px)`,
        left: `calc(${item.lane * 100 / geometry.columns}% + ${item.lane * geometry.gap / geometry.columns}px)`,
        transform: `translateY(${item.start - geometry.scrollMargin}px)`,
      }"
    >
      <ImageCard :image="images[item.index]!" @open="onOpen" />
    </div>
  </div>

  <ErrorMessage
    v-if="error"
    :error="error"
    :title="error.name"
  />

  <StatusBar
    :error="!!error"
    :fetching="fetching || stale"
  />

  <ScrollButtons />
</template>
