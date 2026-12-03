import type { VirtualItem } from "@tanstack/virtual-core";
import { observeWindowOffset, observeWindowRect, Virtualizer, windowScroll } from "@tanstack/virtual-core";

export type Image = { id: string | number; width: number; height: number; tags?: readonly unknown[] | null };

export type GalleryGeometry = { width: number; columns: number; gap: number; scrollMargin: number };
export const initialGeometry: GalleryGeometry = {
  width: 0,
  columns: 1,
  gap: 4,
  scrollMargin: 0,
};

export const estimateCardSize = (image: Image | undefined, geometry: GalleryGeometry) => {
  const width = (geometry.width - (geometry.columns - 1) * geometry.gap) / geometry.columns;
  return image && image.width > 0 && image.height > 0
    ? width * image.height / image.width + (image.tags?.length ? 24 : 0) + geometry.gap
    : 300;
};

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
    if (Object.keys(geometry).some(key => geometry[key as keyof GalleryGeometry] !== previous[key as keyof GalleryGeometry])) {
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

export class GalleryVirtualizer {
  private images: readonly Image[] = [];
  private width = 0;
  private columns = 1;
  private gap = 4;
  private scrollMargin = 0;
  private virtualizer: Virtualizer<Window, HTMLElement>;
  private notify: (layout: GalleryLayout) => void;

  constructor(notify: (layout: GalleryLayout) => void) {
    this.notify = notify;
    this.virtualizer = new Virtualizer<Window, HTMLElement>({
      count: 0,
      getScrollElement: () => typeof window === "undefined"
        ? null
        : window,
      estimateSize: index => this.estimateSize(index),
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

  private estimateSize(index: number) {
    const image = this.images[index];
    const width = (this.width - (this.columns - 1) * this.gap) / this.columns;
    // Tags occupy one line; actual card heights are measured after rendering.
    return image && image.width > 0 && image.height > 0
      ? width * image.height / image.width + (image.tags?.length ? 24 : 0) + this.gap
      : 300;
  }

  private publish() {
    this.notify({
      items: this.virtualizer.getVirtualItems(),
      height: this.virtualizer.getTotalSize(),
      columns: this.columns,
      gap: this.gap,
      scrollMargin: this.scrollMargin,
    });
  }

  private updateOptions() {
    this.virtualizer.setOptions({
      ...this.virtualizer.options,
      count: this.images.length,
      lanes: this.columns,
      gap: this.gap,
      scrollMargin: this.scrollMargin,
    });
    this.virtualizer._willUpdate();
    this.publish();
  }

  setImages(images: readonly Image[]) {
    this.images = images;
    this.updateOptions();
  }

  mount(element: HTMLElement) {
    const updateSize = () => {
      const width = element.clientWidth;
      const columns = window.innerWidth >= 1920
        ? 4
        : window.innerWidth >= 1440
          ? 3
          : window.innerWidth >= 768
            ? 2
            : 1;
      const gap = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.25;
      const margin = element.getBoundingClientRect().top + window.scrollY;
      const changed = width !== this.width || columns !== this.columns || gap !== this.gap;
      this.width = width;
      this.columns = columns;
      this.gap = gap;
      this.scrollMargin = margin;
      if (changed) {
        this.virtualizer.measure();
      }
      this.updateOptions();
    };
    const cleanup = this.virtualizer._didMount();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    window.addEventListener("resize", updateSize);
    updateSize();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSize);
      cleanup();
    };
  }

  measureElement = (element: HTMLElement | null) => {
    this.virtualizer.measureElement(element);
  };
}
