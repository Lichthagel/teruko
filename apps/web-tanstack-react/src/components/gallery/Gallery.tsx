import type { ImageSort } from "models";
import type { FunctionComponent } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import styles from "client-css/m/gallery.module.scss";
import { captureGalleryAnchor, estimateCardSize, imageMeasurementsChanged, initialGeometry, isNearGalleryEnd, observeGallery, restoreGalleryScroll } from "client-virtual";
import { useEffect, useRef, useState } from "react";
import { useImages } from "#/hooks/useImages";
import ErrorMessage from "../status/ErrorMessage";
import StatusBar from "../status/StatusBar";
import ImageCard from "./ImageCard";

const Gallery: FunctionComponent<{
  tags: readonly string[];
  sort: ImageSort;
}> = ({ tags, sort }) => {
  const result = useImages(tags, sort);
  const [geometry, setGeometry] = useState(initialGeometry);
  const galleryRef = useRef<HTMLDivElement>(null);
  const virtualizer = useWindowVirtualizer<HTMLDivElement>({
    count: result.images.length,
    estimateSize: index => estimateCardSize(result.images[index], geometry),
    getItemKey: index => result.images[index]?.id ?? index,
    lanes: geometry.columns,
    gap: geometry.gap,
    scrollMargin: geometry.scrollMargin,
    scrollPaddingStart: result.anchor?.top ?? 0,
    overscan: 3,
    useAnimationFrameWithResizeObserver: true,
  });

  useEffect(() => {
    if (galleryRef.current) {
      return observeGallery(galleryRef.current, setGeometry);
    }
  }, []);

  useEffect(() => {
    virtualizer.measure();
  }, [
    geometry.width,
    geometry.columns,
    geometry.gap,
    virtualizer,
  ]);
  const previousImagesRef = useRef(result.images);
  useEffect(() => {
    if (imageMeasurementsChanged(previousImagesRef.current, result.images)) {
      virtualizer.measure();
    }
    previousImagesRef.current = result.images;
  }, [result.images, virtualizer]);

  const anchor = result.anchor;
  const restoreIndex = anchor
    ? result.images.findIndex(image => String(image.id) === anchor.id)
    : -1;
  const restoreTop = anchor?.top;
  const layoutReady = geometry.width > 0;
  useEffect(() => {
    if (layoutReady && restoreIndex >= 0 && restoreTop !== undefined) {
      return restoreGalleryScroll(virtualizer, restoreIndex, restoreTop);
    }
  }, [
    anchor,
    layoutReady,
    restoreIndex,
    restoreTop,
    virtualizer,
  ]);

  const lastIndex = virtualizer.getVirtualItems().at(-1)?.index;
  const { images, fetching, fetchMore } = result;
  useEffect(() => {
    if (!fetching && layoutReady && isNearGalleryEnd(lastIndex, images.length, geometry.columns)) {
      fetchMore();
    }
  }, [
    fetching,
    fetchMore,
    geometry.columns,
    images.length,
    lastIndex,
    layoutReady,
  ]);

  return (
    <>
      {result.images && (
        <>
          <div
            className={styles.gallery}
            ref={galleryRef}
            data-gallery
            data-gallery-count={images.length}
            style={{
              height: virtualizer.getTotalSize(),
            }}
          >
            {virtualizer.getVirtualItems().map(item => (
              <div
                key={item.key}
                className={styles["virtual-item"]}
                data-index={item.index}
                data-image-id={item.key}
                ref={virtualizer.measureElement}
                style={{
                  width: `calc(${100 / geometry.columns}% - ${geometry.gap * (geometry.columns - 1) / geometry.columns}px)`,
                  left: `calc(${item.lane * 100 / geometry.columns}% + ${item.lane * geometry.gap / geometry.columns}px)`,
                  transform: `translateY(${item.start - geometry.scrollMargin}px)`,
                }}
              >
                <ImageCard image={result.images[item.index]!} onOpen={event => result.saveScroll(captureGalleryAnchor(event))} />
              </div>
            ))}
          </div>
        </>
      )}

      {result.error
        && <ErrorMessage error={result.error} title={result.error.name}></ErrorMessage>}

      <StatusBar error={!!result.error} fetching={result.fetching}></StatusBar>
    </>
  );
};

export default Gallery;
