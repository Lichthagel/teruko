import type { QRL } from "@qwik.dev/core";
import type { UpdateTagResult } from "client-graphql/snippets";
import type { ImageSort } from "models";
import { $, component$ } from "@qwik.dev/core";
import filters from "client-css/m/filters.module.css";
import selectStyles from "client-css/m/select.module.css";
import ArrowDownNarrowWide from "~icons/lucide/arrow-down-narrow-wide";
import ListX from "~icons/lucide/list-x";
import { TagFilter } from "../tag-filter";
import { TagSearch } from "../tag-search";

export const GalleryFilters = component$<{
  filters: { tags: string[]; sort: ImageSort; ready: boolean };
  onUpdateTag$: QRL<(slug: string, tag: UpdateTagResult["updateTag"]) => void>;
}>(({ filters: filterState, onUpdateTag$ }) => {
  const addTag = $((slug: string) => {
    slug = slug.trim();
    if (slug && !filterState.tags.includes(slug))
      filterState.tags = [...filterState.tags, slug];
  });
  return (
    <div class={filters.main}>
      {filterState.tags.length > 0 && (
        <div class={filters["tag-container"]}>
          {filterState.tags.map(slug => (
            <TagFilter
              key={slug}
              slug={slug}
              onRemove$={() => { filterState.tags = filterState.tags.filter(tag => tag !== slug); }}
              onUpdate$={tag => onUpdateTag$(slug, tag)}
            />
          ))}
          <div class={[filters["tag-query"], filters.reset]}>
            <button type="button" aria-label="Clear tag filters" onClick$={() => { filterState.tags = []; }}><ListX aria-hidden="true" width="24" height="24" /></button>
          </div>
        </div>
      )}
      <TagSearch onSelect$={addTag} onClear$={() => { filterState.tags = []; }} />
      <div class={selectStyles.select}>
        <ArrowDownNarrowWide class={selectStyles.icon} width="24" height="24" aria-hidden="true" />
        <select aria-label="Sort" disabled={!filterState.ready} value={filterState.sort} onChange$={(_, select) => { filterState.sort = select.value as ImageSort; }}>
          <option value="NEWEST">newest</option>
          <option value="OLDEST">oldest</option>
          <option value="RANDOM">random</option>
        </select>
      </div>
    </div>
  );
});
