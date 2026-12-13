import { clientOnly } from "@solidjs/web";
import { readGalleryFilters, saveGalleryFilters } from "client-virtual";
import { createEffect, createSignal, Show } from "solid-js";
import { Filters } from "../components/filters/Filters";
import ScrollButtons from "../components/ScrollButtons";
import { setSort, setTags, sort, tags } from "../utils/filters";

const Gallery = clientOnly(() => import("../components/gallery/Gallery"));

export default function Home() {
  const saved = readGalleryFilters();
  const [filtersReady, setFiltersReady] = createSignal(!saved);

  createEffect(() => saved, (filters) => {
    if (filters) {
      setTags(filters.tags);
      setSort(filters.sort);
      setFiltersReady(true);
    }
  });

  // Wait for restoration before saving history or starting the gallery's first query.
  createEffect(() => filtersReady()
    ? [
        tags(),
        sort(),
      ] as const
    : undefined, (filters) => {
    if (filters) {
      saveGalleryFilters(...filters);
    }
  });

  return (
    <>
      <div class="container">
        <Filters />

        <Show when={filtersReady()}>
          <Gallery />
        </Show>
      </div>

      <ScrollButtons />
    </>
  );
}
