import { createFileRoute } from "@tanstack/react-router";
import { readGalleryFilters } from "client-virtual";
import { useLayoutEffect, useState } from "react";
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
  const restored = tags === initial.tags
    ? initial.saved
    : undefined;
  return (
    <>
      <div className="container">
        <Filters />

        <Gallery tags={restored?.tags ?? tags} sort={restored?.sort ?? sort} />
      </div>
      <ScrollButtons />
    </>
  );
};

export const Route = createFileRoute("/")({ component: App });
