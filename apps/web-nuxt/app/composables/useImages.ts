import type { CombinedError, OperationResult } from "@urql/vue";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { GalleryAnchor } from "client-virtual";
import type { ImageSort } from "models";
import {
  createRequest,
  useClientHandle,
} from "@urql/vue";
import { Images } from "client-graphql/snippets";
import { mergeGalleryPage, readGallery, saveGallery, saveGalleryFilters } from "client-virtual";

const getRequest = (
  tags: readonly string[],
  sort: ImageSort,
  cursor?: string,
) =>
  createRequest(
    Images,
    {
      tags,
      after: sort === "NEWEST" || sort === "RANDOM"
        ? cursor
        : undefined,
      before: sort === "OLDEST"
        ? cursor
        : undefined,
      first: sort === "NEWEST" || sort === "RANDOM"
        ? 20
        : undefined,
      last: sort === "OLDEST"
        ? 20
        : undefined,
      random: sort === "RANDOM"
        ? true
        : undefined,
    },
  );

export const useImages = (
  tags: Ref<readonly string[]>,
  sort: Ref<ImageSort>,
) => {
  const clientHandle = useClientHandle();

  const fetching = ref(false);
  const stale = ref(false);
  const error = ref<CombinedError>();

  const saved = readGallery<ImagesResult["images"]["edges"][number]>(tags.value, sort.value);
  const page = shallowRef(saved?.page ?? { edges: [], hasNextPage: true });

  let filtersChanged = !saved;
  let requestId = 0;

  const handleChange = (res: OperationResult<ImagesResult, ImagesArgs>): void => {
    if (res.data) {
      const { before, after, last } = res.operation.variables;
      const { edges, pageInfo } = res.data.images;
      const previous = filtersChanged
        ? { edges: [], hasNextPage: true }
        : page.value;
      page.value = mergeGalleryPage(previous, edges, last ? pageInfo.hasPreviousPage : pageInfo.hasNextPage, last ? before : after);
      filtersChanged = false;
    }

    fetching.value = false;
    stale.value = !!res.stale;
    error.value = res.error;

    if (res.stale || res.error) {
      cancelTimeout();
    } else {
      resetTimeout();
    }
  };

  const newQuery = (cursor?: string, refresh = false) => {
    const id = ++requestId;
    cancelTimeout();
    stale.value = false;
    fetching.value = true;
    error.value = undefined;

    clientHandle.client
      .executeQuery(getRequest(tags.value, sort.value, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
        if (id === requestId) {
          handleChange(res);
        }
      })
      .catch((error_: CombinedError) => {
        if (id === requestId) {
          fetching.value = false;
          error.value = error_;
        }
      });
  };

  const fetchMore = () => {
    const cursor = page.value.edges.at(-1)?.cursor;
    if (cursor && !fetching.value && !error.value && page.value.hasNextPage) {
      newQuery(cursor);
    }
  };

  const refresh = () => {
    newQuery(undefined, true);
  };

  const timeoutId = ref<ReturnType<typeof globalThis.setTimeout>>();

  const cancelTimeout = () => {
    globalThis.clearTimeout(timeoutId.value);
    timeoutId.value = undefined;
  };

  const resetTimeout = () => {
    globalThis.clearTimeout(timeoutId.value);

    if (!fetching.value && !stale.value && !error.value && sort.value === "NEWEST") {
      timeoutId.value = globalThis.setTimeout(refresh, 20_000);
    }
  };

  watch(fetching, resetTimeout);
  watch(stale, resetTimeout);

  watch([tags, sort], () => {
    saveGalleryFilters(tags.value, sort.value);
    filtersChanged = true;
    newQuery();
  }, { immediate: !saved });
  if (saved) {
    resetTimeout();
  }
  onScopeDispose(() => {
    requestId++;
    cancelTimeout();
  });

  return {
    images: computed(() => page.value.edges.map(edge => edge.node)),
    fetching,
    error,
    stale,
    fetchMore,
    anchor: saved?.anchor,
    saveScroll: (anchor: GalleryAnchor | undefined) => saveGallery(anchor, tags.value, sort.value, page.value),
  };
};
