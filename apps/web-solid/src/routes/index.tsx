import { clientOnly } from "@solidjs/web";
import { readGalleryFilters } from "client-virtual";
import { Filters } from "../components/filters/Filters";
import ScrollButtons from "../components/ScrollButtons";
import { setSort, setTags } from "../utils/filters";

const Gallery = clientOnly(() => import("../components/gallery/Gallery"));

export default function Home() {
  const saved = readGalleryFilters();
  if (saved) {
    setTags(saved.tags);
    setSort(saved.sort);
  }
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
