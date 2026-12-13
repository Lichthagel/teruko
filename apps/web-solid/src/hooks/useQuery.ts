import type { AnyVariables, CombinedError, TypedDocumentNode } from "@urql/core";
import { createRequest } from "@urql/core";
import { urqlClient } from "client-graphql";
import { createMemo, from } from "solid-js";

type QueryState<Data> = {
  fetching: boolean;
  data?: Data;
  error?: CombinedError;
};

const idle = { fetching: false };

export const useQuery = <Data, Variables extends AnyVariables>(
  query: TypedDocumentNode<Data, Variables>,
  variables: () => Variables | undefined,
) => {
  const request = createMemo(() => {
    const currentVariables = variables();
    return currentVariables === undefined
      ? undefined
      : createRequest(query, currentVariables);
  }, {
    equals: (previous, next) => previous?.key === next?.key,
  });

  return createMemo<QueryState<Data>>(() => {
    const currentRequest = request();
    if (!currentRequest) {
      return idle;
    }

    return from<QueryState<Data>>((next) => {
      next({ fetching: true });
      const subscription = urqlClient.executeQuery(currentRequest).subscribe(({ data, error, stale, hasNext }) => {
        next({ data, error, fetching: stale || hasNext });
      });
      return () => subscription.unsubscribe();
    });
  }, { ssrSource: "client", loadingValue: idle });
};
