import { component$ } from "@qwik.dev/core";
import { Gallery } from "../components/gallery/gallery";
import { ScrollButtons } from "../components/scroll-buttons";

export const head = { title: "てる子" };

export default component$(() => (
  <main class="container">
    <Gallery />
    <ScrollButtons />
  </main>
));
