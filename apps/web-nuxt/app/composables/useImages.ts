import type { CombinedError, OperationResult } from "@urql/vue";
import type { ImagesArgs, ImagesResult } from "client-graphql/snippets";
import type { ImageSort } from "models";
import {
  createRequest,
  useClientHandle,
} from "@urql/vue";
import { galleryState, mergeGalleryPage } from "client-graphql/gallery";
import { Images } from "client-graphql/snippets";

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

  const state = galleryState(tags.value, sort.value);
  const edges = ref<ImagesResult["images"]["edges"]>(state.edges);
  const hasNextPage = ref(state.hasNextPage);

  let disposed = false;

  const handleChange = (res: OperationResult<ImagesResult, ImagesArgs>): void => {
    if (res.data) {
      const { before, after, last } = res.operation.variables;
      const next = mergeGalleryPage(state, res.data.images, last ? before : after, !!last);
      state.edges = next.edges;
      state.hasNextPage = next.hasNextPage;
      edges.value = next.edges;
      hasNextPage.value = next.hasNextPage;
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
    stale.value = false;
    fetching.value = true;
    error.value = undefined;

    const requested = state;
    clientHandle.client
      .executeQuery(getRequest(tags.value, sort.value, cursor), {
        requestPolicy: refresh ? "network-only" : "cache-first",
      })
      .toPromise()
      .then((res) => {
        if (!disposed && state === requested)
          handleChange(res);
      })
      .catch((error_: CombinedError) => {
        error.value = error_;
      });
  };

  const fetchMore = () => {
    if (!fetching.value && !error.value && hasNextPage.value) {
      newQuery(edges.value.at(-1)?.cursor);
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

    if (!fetching.value && !stale.value && sort.value === "NEWEST") {
      timeoutId.value = globalThis.setTimeout(refresh, 20_000);
    }
  };

  watch(fetching, resetTimeout);
  watch(stale, resetTimeout);

  onMounted(() => {
    if (state.edges.length === 0)
      newQuery();
    else resetTimeout();
  });
  onScopeDispose(() => {
    disposed = true;
    cancelTimeout();
  });

  return {
    images: computed(() => edges.value.map(edge => edge.node)),
    fetching,
    error,
    stale,
    fetchMore,
  };
};
