import type { VirtualItem } from "@tanstack/virtual-core";
import type { ImageSort } from "models";
import type { ImagesResult } from "./snippets/index.js";

type Edges = ImagesResult["images"]["edges"];

export const mergeGalleryPage = (
  previous: Pick<GalleryState, "edges" | "hasNextPage">,
  { edges, pageInfo }: ImagesResult["images"],
  cursor: string | null | undefined,
  backwards: boolean,
) => {
  const hasNextPage = backwards ? pageInfo.hasPreviousPage : pageInfo.hasNextPage;
  if (cursor) {
    const seen = new Set(previous.edges.map(edge => edge.node.id));
    const added = edges.filter(edge => !seen.has(edge.node.id));
    // Pagination uses the last visible edge's cursor. A duplicate-only page
    // cannot advance it, even if the server advertises more results.
    return {
      edges: added.length
        ? [
            ...previous.edges,
            ...added,
          ]
        : previous.edges,
      hasNextPage: hasNextPage && added.length > 0 && added.at(-1)?.cursor !== cursor,
    };
  }

  const last = edges.at(-1);
  const overlap = last
    ? previous.edges.findIndex(edge => edge.cursor === last.cursor)
    : -1;
  const tail = overlap >= 0
    ? previous.edges.slice(overlap + 1)
    : [];
  return {
    edges: [
      ...edges,
      ...tail,
    ],
    hasNextPage: tail.length ? previous.hasNextPage : hasNextPage,
  };
};

type GalleryState = {
  key: string;
  edges: Edges;
  hasNextPage: boolean;
  offset: number;
  measurements: VirtualItem[];
  width: number;
  anchor?: { id: number; top: number; fraction: number };
  layout?: ReturnType<typeof galleryLayout>;
};

// Browser-only, single active filter set: never share user data between SSR requests.
let saved: GalleryState | undefined;
export const galleryState = (tags: readonly string[], sort: ImageSort): GalleryState => {
  const key = JSON.stringify([
    sort,
    [...tags].sort(),
  ]);
  if (typeof window === "undefined") {
    return {
      key,
      edges: [],
      hasNextPage: true,
      offset: 0,
      measurements: [],
      width: 0,
    };
  }
  if (saved?.key !== key) {
    saved = {
      key,
      edges: [],
      hasNextPage: true,
      offset: 0,
      measurements: [],
      width: 0,
    };
  }
  return saved;
};

export const galleryLayout = (element: HTMLElement) => ({
  columns: Number.parseInt(getComputedStyle(element).getPropertyValue("--gallery-columns")) || 1,
  width: element.clientWidth,
  margin: element.getBoundingClientRect().top + window.scrollY,
  gap: Number.parseFloat(getComputedStyle(element).columnGap) || 4,
});

export const estimateCard = (image: Edges[number]["node"] | undefined, width: number) =>
  image?.width && image.height
    ? Math.max(width * 0.2, Math.min(1500, width * 3, Math.min(width, image.width) * image.height / image.width)) + (image.tags?.some(tag => !tag.slug.startsWith("artist_"))
      ? 28
      : 4)
    : 400;

export const initialGalleryLayout = (state?: GalleryState) => state?.layout ?? ({
  columns: 1,
  width: 0,
  margin: 0,
  gap: 4,
});

export const virtualGalleryOptions = (images: Edges[number]["node"][], state: GalleryState, layout: ReturnType<typeof galleryLayout>) => ({
  count: images.length,
  enabled: layout.width > 0,
  lanes: layout.columns,
  gap: layout.gap,
  overscan: 3,
  useAnimationFrameWithResizeObserver: true,
  scrollMargin: layout.margin,
  initialOffset: state.offset,
  initialMeasurementsCache: layout.width === 0 || state.width === layout.width
    ? state.measurements
    : [],
  getItemKey: (index: number) => images[index]!.id,
  estimateSize: (index: number) => estimateCard(images[index], (layout.width - layout.gap * (layout.columns - 1)) / layout.columns),
});

export const virtualCardStyle = (item: VirtualItem, layout: ReturnType<typeof galleryLayout>) => ({
  width: `${(layout.width - layout.gap * (layout.columns - 1)) / layout.columns}px`,
  transform: `translate(${item.lane * (layout.width + layout.gap) / layout.columns}px, ${item.start - layout.margin}px)`,
});

export const watchGallery = (
  element: HTMLElement,
  state: GalleryState,
  update: (layout: ReturnType<typeof galleryLayout>) => void,
  snapshot: () => VirtualItem[],
  jumpToIndex: (index: number) => void,
  invalidateMeasurements: () => void,
) => {
  let current = state.layout;
  let restoring = false;
  let frame = 0;
  let resizeFrame = 0;
  const columnsChanged = (layout: ReturnType<typeof galleryLayout>) =>
    current && (current.width !== layout.width || current.columns !== layout.columns);
  const scroll = () => {
    if (restoring || columnsChanged(galleryLayout(element)))
      return;
    state.offset = window.scrollY;
    const cards = [
      ...element.querySelectorAll<HTMLElement>("[data-index]"),
    ];
    const anchor = cards.find((card) => {
      const rect = card.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < window.innerHeight;
    });
    if (anchor) {
      const index = Number(anchor.dataset.index);
      const image = state.edges[index]?.node;
      if (!image)
        return;
      const rect = anchor.getBoundingClientRect();
      state.anchor = {
        id: image.id,
        top: rect.top,
        fraction: rect.top < 0 && rect.height > 0
          ? -rect.top / rect.height
          : 0,
      };
    } else {
      state.anchor = undefined;
    }
  };
  const restore = (reflow: boolean) => {
    cancelAnimationFrame(frame);
    restoring = true;
    const offset = state.offset;
    const anchor = reflow ? state.anchor : undefined;
    const index = anchor
      ? state.edges.findIndex(edge => edge.node.id === anchor.id)
      : -1;
    let remaining = 10;
    const position = () => {
      const card = index >= 0
        ? element.querySelector<HTMLElement>(`[data-index="${index}"]`)
        : null;
      if (card && anchor) {
        const rect = card.getBoundingClientRect();
        const top = anchor.fraction
          ? -rect.height * anchor.fraction
          : anchor.top;
        window.scrollTo({ top: window.scrollY + rect.top - top, behavior: "instant" });
      } else if (index >= 0) {
        jumpToIndex(index);
      } else {
        window.scrollTo({ top: offset, behavior: "instant" });
      }
      // Routers and dynamic measurements can adjust scroll after the first paint.
      if (--remaining > 0) {
        frame = requestAnimationFrame(position);
      } else {
        restoring = false;
        scroll();
      }
    };

    frame = requestAnimationFrame(() => {
      if (reflow)
        invalidateMeasurements();
      if (index >= 0) {
        jumpToIndex(index);
        frame = requestAnimationFrame(position);
      } else {
        position();
      }
    });
  };
  const resize = (initial = false) => {
    const layout = galleryLayout(element);
    const reflow = !!columnsChanged(layout);
    if (!current || reflow || current.margin !== layout.margin || current.gap !== layout.gap) {
      current = state.layout = layout;
      update(layout);
    }
    if (initial || reflow)
      restore(reflow);
  };
  // Defer layout reads and framework updates until after ResizeObserver delivery;
  // changing virtualizer measurements in the observer callback can loop.
  const observer = new ResizeObserver(() => {
    if (!resizeFrame) {
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        resize();
      });
    }
  });
  observer.observe(element);
  resize(true);
  window.addEventListener("scroll", scroll, { passive: true });
  const interrupt = () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(resizeFrame);
    restoring = false;
    scroll();
  };
  window.addEventListener("wheel", interrupt, { passive: true });
  window.addEventListener("touchstart", interrupt, { passive: true });
  window.addEventListener("keydown", interrupt);
  element.addEventListener("pointerdown", interrupt);
  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(resizeFrame);
    observer.disconnect();
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("wheel", interrupt);
    window.removeEventListener("touchstart", interrupt);
    window.removeEventListener("keydown", interrupt);
    element.removeEventListener("pointerdown", interrupt);
    state.measurements = snapshot();
    state.width = state.layout?.width ?? element.clientWidth;
  };
};
