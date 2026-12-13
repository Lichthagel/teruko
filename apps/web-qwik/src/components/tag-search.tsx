import type { QRL } from "@qwik.dev/core";
import type { TagSuggestionsResult } from "client-graphql/snippets";
import { $, component$, useSignal, useVisibleTask$ } from "@qwik.dev/core";
import search from "client-css/m/taginput.module.css";
import { urqlClient } from "client-graphql";
import { TagSuggestions } from "client-graphql/snippets";
import LoaderCircle from "~icons/lucide/loader-circle";
import Search from "~icons/lucide/search";

export const TagSearch = component$<{
  onSelect$: QRL<(slug: string) => void>;
  onClear$: QRL<() => void>;
}>(({ onSelect$, onClear$ }) => {
  const query = useSignal("");
  const suggestions = useSignal<TagSuggestionsResult["tagSuggestions"]>([]);
  const activeSuggestion = useSignal(0);
  const searchLoading = useSignal(false);
  const addTag = $((slug: string) => {
    query.value = "";
    suggestions.value = [];
    searchLoading.value = false;
    activeSuggestion.value = 0;
    return onSelect$(slug);
  });

  useVisibleTask$(({ track, cleanup }) => {
    const text = track(query).trim();
    suggestions.value = [];
    searchLoading.value = text.length >= 3;
    if (text.length < 3)
      return;
    let active = true;
    const timer = setTimeout(async () => {
      const result = await urqlClient.query(TagSuggestions, { query: text }).toPromise();
      if (active && query.value.trim() === text) {
        suggestions.value = result.data?.tagSuggestions ?? [];
        searchLoading.value = false;
      }
    }, 150);
    cleanup(() => {
      active = false;
      clearTimeout(timer);
    });
  });

  return (
    <form
      class={search["search-container"]}
      preventdefault:submit
      onSubmit$={() => {
        const selected = suggestions.value[activeSuggestion.value];
        if (selected)
          return addTag(selected.slug);
      }}
    >
      <Search width="24" height="24" aria-hidden="true" />
      <input
        aria-label="Search tags"
        type="text"
        placeholder="Search..."
        value={query.value}
        onInput$={(_, field) => {
          suggestions.value = [];
          activeSuggestion.value = 0;
          query.value = field.value;
        }}
        onKeyDown$={(event) => {
          if (event.key === "ArrowDown" && activeSuggestion.value < suggestions.value.length - 1)
            activeSuggestion.value++;
          if (event.key === "ArrowUp" && activeSuggestion.value > 0)
            activeSuggestion.value--;
          if (event.key === "Escape") {
            query.value = "";
            suggestions.value = [];
            activeSuggestion.value = 0;
            return onClear$();
          }
        }}
      />
      {searchLoading.value && <div class={search["suggestions-loading"]} role="status" aria-label="Loading tag suggestions"><LoaderCircle aria-hidden="true" width="24" height="24" class={search.icon} /></div>}
      {suggestions.value.length > 0 && (
        <ul class={search["suggestions-container"]}>
          {suggestions.value.map((tag, index) => {
            const active = activeSuggestion.value === index;
            const color = tag.category?.color ?? undefined;
            return (
              <li
                key={tag.slug}
                class={active ? search.active : undefined}
                style={active
                  ? { backgroundColor: color }
                  : { color }}
                onMouseEnter$={() => { activeSuggestion.value = index; }}
                onClick$={() => addTag(tag.slug)}
              >
                {tag.slug}
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
});
