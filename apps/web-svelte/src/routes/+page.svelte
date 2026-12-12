<script lang="ts">
  import { readGalleryFilters, saveGalleryFilters } from "client-virtual";
  import Filters from "#lib/components/filters/Filters.svelte";
  import Gallery from "#lib/components/Gallery.svelte";
  import ScrollButtons from "#lib/components/ScrollButtons.svelte";
  import { filters } from "#lib/filters.svelte.js";

  const saved = readGalleryFilters();
  if (saved) {
    Object.assign(filters, saved);
  }
  $effect(() => saveGalleryFilters(filters.tags, filters.sort));
</script>

<svelte:head>
  <title>てる子</title>
</svelte:head>

<div class="container">
  <Filters />

  <Gallery sort={filters.sort} tags={filters.tags} />
</div>

<ScrollButtons />
