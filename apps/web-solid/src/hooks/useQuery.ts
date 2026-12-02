import type { AnyVariables, CombinedError, TypedDocumentNode } from "@urql/core";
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
) =>
  createMemo<QueryState<Data>>(() => {
    const currentVariables = variables();
    if (currentVariables === undefined) {
      return idle;
    }

    return from<QueryState<Data>>((next) => {
      next({ fetching: true });
      const subscription = urqlClient.query(query, currentVariables).subscribe(({ data, error, stale, hasNext }) => {
        next({ data, error, fetching: stale || hasNext });
      });
      return () => subscription.unsubscribe();
    });
  }, { ssrSource: "client", loadingValue: idle });
