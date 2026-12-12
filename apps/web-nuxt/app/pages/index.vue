<script setup lang="ts">
import { readGalleryFilters } from "client-virtual";

useHead({
  title: "てる子",
});

const { tags, sort } = useFilters();
const saved = readGalleryFilters();
if (saved) {
  tags.value = saved.tags;
  sort.value = saved.sort;
}
</script>

<template>
  <div class="container">
    <Filters />

    <Gallery
      :sort="sort"
      :tags="tags"
    />
  </div>
</template>
