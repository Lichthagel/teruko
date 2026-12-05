<script setup lang="ts">
import type { ImageSort } from "models";
import type { ComponentPublicInstance } from "#imports";
import { useWindowVirtualizer } from "@tanstack/vue-virtual";
import styles from "client-css/m/gallery.module.scss";
import { captureGalleryAnchor, estimateCardSize, initialGeometry, observeGallery, restoreGalleryScroll } from "client-virtual";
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
watch(() => [geometry.value.width, geometry.value.columns], () => virtualizer.value.measure());
onMounted(() => {
  if (gallery.value) {
    const cleanup = observeGallery(gallery.value, value => geometry.value = value);
    onUnmounted(cleanup);
    const index = anchor
      ? images.value.findIndex(image => String(image.id) === anchor.id)
      : -1;
    if (anchor && index >= 0) {
      onUnmounted(restoreGalleryScroll(virtualizer.value, index));
    }
  }
});

const onOpen = (event: MouseEvent) => saveScroll(captureGalleryAnchor(event, virtualizer.value));

const measureItem = (node: Element | ComponentPublicInstance | null) => {
  virtualizer.value.measureElement(node instanceof HTMLElement
    ? node
    : null);
};

const observer = ref<IntersectionObserver>();
const endElement = shallowRef<Element>();

const endRef = (node: ComponentPublicInstance | Element | null) => {
  endElement.value = node instanceof Element
    ? node
    : undefined;
  if (observer.value) {
    observer.value.disconnect();
  }

  observer.value = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) {
      fetchMore();
    }
  }, { rootMargin: "500px" });

  if (node) {
    observer.value.observe(node as Element);
  }
};

watch(fetching, (loading) => {
  if (!loading && endElement.value) {
    observer.value?.unobserve(endElement.value);
    observer.value?.observe(endElement.value);
  }
});
onUnmounted(() => observer.value?.disconnect());
</script>

<template>
  <div
    ref="gallery"
    :class="styles.gallery"
    :style="{ height: `${virtualizer.getTotalSize()}px` }"
  >
    <div
      v-for="item in virtualizer.getVirtualItems()"
      :key="item.key"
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
  <div :ref="endRef" :class="styles.sentinel" />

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
