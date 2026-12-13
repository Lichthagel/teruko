import type { VirtualItem } from "@tanstack/virtual-core";
import { observeWindowOffset, observeWindowRect, Virtualizer, windowScroll } from "@tanstack/virtual-core";

export { detailImageLoaded } from "./image-transition.js";
export { createImageNavigation } from "./navigation.js";
export type { ImageNavigationSnapshot } from "./navigation.js";
export { isNearGalleryEnd, mergeGalleryPage } from "./page.js";
export type { Page } from "./page.js";
export { captureGalleryAnchor, hasGallerySnapshot, readGallery, readGalleryFilters, restoreGalleryScroll, saveGallery, saveGalleryFilters } from "./scroll.js";
export type { GalleryAnchor } from "./scroll.js";

export type Image = { id: string | number; width: number; height: number; tags?: readonly { slug: string }[] | null };

export type GalleryGeometry = { width: number; columns: number; gap: number; scrollMargin: number };
export const initialGeometry: GalleryGeometry = {
  width: 0,
  columns: 1,
  gap: 4,
  scrollMargin: 0,
};

export const estimateCardSize = (image: Image | undefined, geometry: GalleryGeometry) => {
  if (!image || image.width <= 0 || image.height <= 0 || geometry.width === 0) {
    return 300;
  }

  const laneWidth = (geometry.width - (geometry.columns - 1) * geometry.gap) / geometry.columns;
  const width = Math.min(laneWidth, image.width);
  const tagsHeight = image.tags?.some(tag => !tag.slug.startsWith("artist_"))
    ? 24
    : 0;
  return width * image.height / image.width + tagsHeight + geometry.gap;
};

export const imageMeasurementsChanged = (previous: readonly Image[], next: readonly Image[]) =>
  previous.some((image, index) => {
    const updated = next[index];
    return !updated
      || image.id !== updated.id
      || image.width !== updated.width
      || image.height !== updated.height
      || !!image.tags?.some(tag => !tag.slug.startsWith("artist_")) !== !!updated.tags?.some(tag => !tag.slug.startsWith("artist_"));
  });

export const observeGallery = (element: HTMLElement, notify: (geometry: GalleryGeometry) => void) => {
  let previous = initialGeometry;
  const update = () => {
    const geometry = {
      width: element.clientWidth,
      columns: window.innerWidth >= 1920
        ? 4
        : window.innerWidth >= 1440
          ? 3
          : window.innerWidth >= 768
            ? 2
            : 1,
      gap: Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.25,
      scrollMargin: element.getBoundingClientRect().top + window.scrollY,
    };
    if (cardMeasurementsChanged(previous, geometry) || geometry.scrollMargin !== previous.scrollMargin) {
      previous = geometry;
      notify(geometry);
    }
  };
  const observer = new ResizeObserver(update);
  observer.observe(element);
  window.addEventListener("resize", update);
  update();
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", update);
  };
};

export const cardMeasurementsChanged = (previous: GalleryGeometry, current: GalleryGeometry) =>
  previous.width !== current.width || previous.columns !== current.columns || previous.gap !== current.gap;

export type GalleryLayout = {
  items: VirtualItem[];
  height: number;
  columns: number;
  gap: number;
  scrollMargin: number;
};

export const emptyLayout: GalleryLayout = {
  items: [],
  height: 0,
  columns: 1,
  gap: 4,
  scrollMargin: 0,
};

export class GalleryVirtualizer<TImage extends Image> {
  private images: readonly TImage[] = [];
  private geometry = initialGeometry;
  private virtualizer: Virtualizer<Window, HTMLElement>;
  private notify: (layout: GalleryLayout, images: readonly TImage[]) => void;

  constructor(notify: (layout: GalleryLayout, images: readonly TImage[]) => void) {
    this.notify = notify;
    this.virtualizer = new Virtualizer<Window, HTMLElement>({
      count: 0,
      getScrollElement: () => typeof window === "undefined"
        ? null
        : window,
      estimateSize: index => estimateCardSize(this.images[index], this.geometry),
      getItemKey: index => this.images[index]?.id ?? index,
      observeElementRect: observeWindowRect,
      observeElementOffset: observeWindowOffset,
      scrollToFn: windowScroll,
      initialOffset: () => typeof window === "undefined"
        ? 0
        : window.scrollY,
      overscan: 3,
      useAnimationFrameWithResizeObserver: true,
      onChange: () => this.publish(),
    });
  }

  private publish() {
    this.notify({
      items: this.virtualizer.getVirtualItems(),
      height: this.virtualizer.getTotalSize(),
      columns: this.geometry.columns,
      gap: this.geometry.gap,
      scrollMargin: this.geometry.scrollMargin,
    }, this.images);
  }

  private updateOptions(resetMeasurements = false, scrollPaddingStart = this.virtualizer.options.scrollPaddingStart) {
    this.virtualizer.setOptions({
      ...this.virtualizer.options,
      count: this.images.length,
      lanes: this.geometry.columns,
      gap: this.geometry.gap,
      scrollMargin: this.geometry.scrollMargin,
      scrollPaddingStart,
    });
    if (resetMeasurements) {
      this.virtualizer.measure();
    }
    this.virtualizer._willUpdate();
    this.publish();
  }

  setImages(images: readonly TImage[], scrollPaddingStart: number) {
    const resetMeasurements = imageMeasurementsChanged(this.images, images);
    this.images = images;
    // The core caches masonry positions by index; only appends preserve those positions.
    this.updateOptions(resetMeasurements, scrollPaddingStart);
  }

  mount(element: HTMLElement) {
    const cleanup = this.virtualizer._didMount();
    const stopObserving = observeGallery(element, (geometry) => {
      const needsMeasurement = cardMeasurementsChanged(this.geometry, geometry);
      this.geometry = geometry;
      this.updateOptions(needsMeasurement);
    });
    return () => {
      stopObserving();
      cleanup();
    };
  }

  measureElement = (element: HTMLElement | null) => {
    this.virtualizer.measureElement(element);
  };

  scrollToIndex: Virtualizer<Window, HTMLElement>["scrollToIndex"] = (...args) => this.virtualizer.scrollToIndex(...args);

  cancelScroll = () => this.virtualizer.cancelScroll();
}
