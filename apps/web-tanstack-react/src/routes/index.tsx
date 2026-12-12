import { createFileRoute } from "@tanstack/react-router";
import { readGalleryFilters, saveGalleryFilters } from "client-virtual";
import { useEffect, useLayoutEffect, useState } from "react";
import { Filters } from "#/components/filters/Filters";
import Gallery from "#/components/gallery/Gallery";
import ScrollButtons from "#/components/ScrollButtons";
import { useFilters } from "#/stores/filters";

const App = () => {
  const { tags, sort, setTags, setSort } = useFilters();
  const [initial] = useState(() => ({
    tags,
    saved: readGalleryFilters(),
  }));
  useLayoutEffect(() => {
    if (initial.saved) {
      setTags(initial.saved.tags);
      setSort(initial.saved.sort);
    }
  }, [initial, setTags, setSort]);
  // The gallery reads its scroll snapshot on the first render, before the provider updates.
  const gallery = tags === initial.tags && initial.saved
    ? initial.saved
    : { tags, sort };
  useEffect(() => saveGalleryFilters(gallery.tags, gallery.sort), [gallery.tags, gallery.sort]);
  return (
    <>
      <div className="container">
        <Filters />

        <Gallery {...gallery} />
      </div>
      <ScrollButtons />
    </>
  );
};

export const Route = createFileRoute("/")({ component: App });
