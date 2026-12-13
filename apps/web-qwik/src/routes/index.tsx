import type { NoSerialize } from "@qwik.dev/core";
import type { ImagesResult, TagSuggestionsResult } from "client-graphql/snippets";
import type { Page } from "client-virtual";
import type { ImageExt, ImageSort } from "models";
import { $, component$, noSerialize, useSignal, useStore, useVisibleTask$ } from "@qwik.dev/core";
import { Link, useLocation } from "@qwik.dev/router";
import button from "client-css/m/button.module.css";
import errorStyles from "client-css/m/error.module.css";
import filters from "client-css/m/filters.module.css";
import styles from "client-css/m/gallery.module.css";
import selectStyles from "client-css/m/select.module.css";
import status from "client-css/m/status.module.css";
import search from "client-css/m/taginput.module.css";
import { urqlClient } from "client-graphql";
import { Images, TagSuggestions } from "client-graphql/snippets";
import { captureGalleryAnchor, emptyLayout, GalleryVirtualizer, isNearGalleryEnd, mergeGalleryPage, readGallery, readGalleryFilters, restoreGalleryScroll, saveGallery, saveGalleryFilters } from "client-virtual";
import ArrowDownNarrowWide from "~icons/lucide/arrow-down-narrow-wide";
import ListX from "~icons/lucide/list-x";

import LoaderCircle from "~icons/lucide/loader-circle";
import Search from "~icons/lucide/search";
import { ScrollButtons } from "../scroll-buttons";
import { TagFilter } from "../tag-editor";
import galleryErrorStyles from "./gallery-error.module.css";

type Edge = ImagesResult["images"]["edges"][number];

export const head = { title: "てる子" };

export default component$(() => {
  const location = useLocation();
  const element = useSignal<HTMLDivElement>();
  const layout = useSignal(emptyLayout);
  const virtualizer = useSignal<NoSerialize<GalleryVirtualizer<ImageExt>>>();
  const state = useStore({
    sort: "NEWEST" as ImageSort,
    tags: [] as string[],
    ready: false,
    loading: false,
    error: "",
  });
  const page = useSignal<Page<Edge>>({ edges: [], hasNextPage: false });
  const query = useSignal("");
  const suggestions = useSignal<TagSuggestionsResult["tagSuggestions"]>([]);
  const activeSuggestion = useSignal(0);
  const searchLoading = useSignal(false);
  const restoredPage = useSignal(0);
  const retry = useSignal<NoSerialize<() => Promise<void>>>();
  const addTag = $((slug: string) => {
    slug = slug.trim();
    if (slug && !state.tags.includes(slug))
      state.tags = [...state.tags, slug];
    query.value = "";
    suggestions.value = [];
    searchLoading.value = false;
    activeSuggestion.value = 0;
  });

  useVisibleTask$(({ cleanup }) => {
    const saved = readGalleryFilters();
    if (saved) {
      state.tags = saved.tags;
      state.sort = saved.sort;
    }
    const tag = location.url.searchParams.get("tag");
    if (tag) {
      state.tags = [tag];
      window.history.replaceState(window.history.state, "", "/");
    }
    const instance = new GalleryVirtualizer<ImageExt>((value) => {
      layout.value = value;
    });
    virtualizer.value = noSerialize(instance);
    cleanup(instance.mount(element.value!));
    const restoreCachedPage = (event: PageTransitionEvent) => {
      if (event.persisted)
        restoredPage.value++;
    };
    // Back can interrupt detail navigation before the gallery is unmounted.
    const restoreCurrentEntry = () => {
      if (window.location.pathname === "/")
        restoredPage.value++;
    };
    window.addEventListener("pageshow", restoreCachedPage);
    window.addEventListener("popstate", restoreCurrentEntry);
    cleanup(() => {
      window.removeEventListener("pageshow", restoreCachedPage);
      window.removeEventListener("popstate", restoreCurrentEntry);
    });
    state.ready = true;
  }, { strategy: "document-ready" });

  useVisibleTask$(({ track, cleanup }) => {
    const ready = track(() => state.ready);
    track(restoredPage);
    const tags = track(() => [...state.tags]);
    const sort = track(() => state.sort);
    const instance = virtualizer.value;
    if (!ready || !instance)
      return;

    saveGalleryFilters(tags, sort);
    const saved = readGallery<Edge>(tags, sort);
    let active = true;
    let pending = false;
    let restoreFrame = 0;
    let stopRestoring: (() => void) | undefined;
    const update = (value: Page<Edge>, padding = 0) => {
      page.value = value;
      instance.setImages(value.edges.map(edge => edge.node), padding);
    };
    const load = async (cursor?: string) => {
      if (pending)
        return;
      pending = true;
      retry.value = undefined;
      state.loading = true;
      state.error = "";
      const oldest = sort === "OLDEST";
      try {
        const result = await urqlClient.query(Images, {
          tags,
          after: oldest ? null : cursor,
          before: oldest ? cursor : null,
          first: oldest ? null : 20,
          last: oldest ? 20 : null,
          random: sort === "RANDOM",
        }, { requestPolicy: "network-only" }).toPromise();
        if (!active)
          return;
        if (result.error || !result.data)
          throw result.error ?? new Error("Unable to load images");
        const { edges, pageInfo } = result.data.images;
        const unique = [
          ...new Map(edges.map(edge => [edge.node.id, edge])).values(),
        ];
        update(mergeGalleryPage(page.value, unique, oldest ? pageInfo.hasPreviousPage : pageInfo.hasNextPage, cursor));
      } catch (error) {
        if (active) {
          state.error = String(error);
          retry.value = noSerialize(() => load(cursor));
        }
      } finally {
        pending = false;
        if (active)
          state.loading = false;
      }
    };
    if (saved) {
      state.loading = false;
      state.error = "";
      update(saved.page, saved.anchor.top);
      const index = saved.page.edges.findIndex(edge => String(edge.node.id) === saved.anchor.id);
      if (index >= 0) {
        const restore = () => {
          if (location.isNavigating) {
            restoreFrame = requestAnimationFrame(restore);
          } else {
            stopRestoring = restoreGalleryScroll(instance, index, saved.anchor.top);
          }
        };
        restoreFrame = requestAnimationFrame(restore);
      }
    } else {
      update({ edges: [], hasNextPage: false });
      void load();
    }
    const check = () => {
      if (!active || !page.value.hasNextPage || state.error)
        return;
      const { items, columns } = layout.value;
      const { edges } = page.value;
      if (isNearGalleryEnd(items.at(-1)?.index, edges.length, columns))
        void load(edges.at(-1)?.cursor);
    };
    window.addEventListener("scroll", check, { passive: true });
    const pagination = window.setInterval(check, 250);
    const refresh = sort === "NEWEST"
      ? window.setInterval(() => {
          if (!state.error)
            void load();
        }, 30000)
      : undefined;
    cleanup(() => {
      active = false;
      retry.value = undefined;
      cancelAnimationFrame(restoreFrame);
      stopRestoring?.();
      window.removeEventListener("scroll", check);
      window.clearInterval(pagination);
      window.clearInterval(refresh);
    });
  }, { strategy: "document-ready" });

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
    <main class="container">
      <div class={filters.main}>
        {state.tags.length > 0 && (
          <div class={filters["tag-container"]}>
            {state.tags.map(slug => (
              <TagFilter
                key={slug}
                slug={slug}
                onRemove$={() => { state.tags = state.tags.filter(tag => tag !== slug); }}
                onRename$={(newSlug) => {
                  state.tags = [
                    ...new Set(state.tags.map(tag => tag === slug
                      ? newSlug
                      : tag)),
                  ];
                }}
              />
            ))}
            <div class={[filters["tag-query"], filters.reset]}>
              <button type="button" aria-label="Clear tag filters" onClick$={() => { state.tags = []; }}><ListX aria-hidden="true" width="24" height="24" /></button>
            </div>
          </div>
        )}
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
                state.tags = [];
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
        <div class={selectStyles.select}>
          <ArrowDownNarrowWide class={selectStyles.icon} width="24" height="24" aria-hidden="true" />
          <select aria-label="Sort" value={state.sort} onChange$={(_, select) => { state.sort = select.value as ImageSort; }}>
            <option value="NEWEST">newest</option>
            <option value="OLDEST">oldest</option>
            <option value="RANDOM">random</option>
          </select>
        </div>
      </div>
      <div class={styles.gallery} ref={element} style={{ height: `${layout.value.height}px` }} data-gallery data-gallery-count={page.value.edges.length}>
        {layout.value.items.map((item) => {
          const image = page.value.edges[item.index]?.node;
          if (!image || image.id !== item.key)
            return null;
          const { columns, gap, scrollMargin } = layout.value;
          return (
            <div
              key={image.id}
              class={styles["virtual-item"]}
              data-index={item.index}
              data-image-id={image.id}
              style={{
                width: `calc(${100 / columns}% - ${gap * (columns - 1) / columns}px)`,
                left: `calc(${item.lane * 100 / columns}% + ${item.lane * gap / columns}px)`,
                transform: `translateY(${item.start - scrollMargin}px)`,
              }}
            >
              <div class={styles.card}>
                <Link
                  href={`/${image.id}`}
                  onClick$={(event) => {
                    saveGallery(captureGalleryAnchor(event, false), [...state.tags], state.sort, page.value);
                  }}
                >
                  <div class={styles["image-container"]}>
                    <img alt={image.title ?? image.filename} height={image.height} width={image.width} src={`/img/${encodeURIComponent(image.filename)}`} />
                    {image.title && <div>{image.title}</div>}
                  </div>
                </Link>
                <div class={styles["tag-list"]}>
                  {image.tags?.filter(tag => !tag.slug.startsWith("artist_")).map(tag => <button key={tag.slug} type="button" style={{ backgroundColor: tag.category?.color ?? "gray" }} onClick$={() => { state.tags = [tag.slug]; }}>{tag.slug}</button>)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {state.error && (
        <div class={[errorStyles.content, galleryErrorStyles.banner]}>
          <p role="alert">{state.error}</p>
          <button class={button.button} type="button" onClick$={() => retry.value?.()}>Retry</button>
        </div>
      )}
      <div class={[status.bar, state.loading && status.busy, !!state.error && status.error]} />
      <ScrollButtons />
    </main>
  );
});
