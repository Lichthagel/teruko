import { clientOnly } from "@solidjs/web";
import { readGalleryFilters, saveGalleryFilters } from "client-virtual";
import { createEffect } from "solid-js";
import { Filters } from "../components/filters/Filters";
import ScrollButtons from "../components/ScrollButtons";
import { setSort, setTags, sort, tags } from "../utils/filters";

const Gallery = clientOnly(() => import("../components/gallery/Gallery"));

export default function Home() {
  const saved = readGalleryFilters();
  if (saved) {
    setTags(saved.tags);
    setSort(saved.sort);
  }
  createEffect(() => [
    tags(),
    sort(),
  ] as const, ([tags, sort]) => saveGalleryFilters(tags, sort));
  return (
    <>
      <div class="container">
        <Filters />

        <Gallery />
      </div>

      <ScrollButtons />
    </>
  );
}
