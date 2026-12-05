import { clientOnly } from "@solidjs/web";
import { Filters } from "../components/filters/Filters";
import ScrollButtons from "../components/ScrollButtons";

const Gallery = clientOnly(() => import("../components/gallery/Gallery"));

export default function Home() {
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
