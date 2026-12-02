import type { AnyVariables, CombinedError, TypedDocumentNode } from "@urql/core";
import { urqlClient } from "client-graphql";
import { createEffect, createSignal } from "solid-js";

type QueryState<Data> = {
  fetching: boolean;
  data?: Data;
  error?: CombinedError;
};

export const useQuery = <Data, Variables extends AnyVariables>(
  query: TypedDocumentNode<Data, Variables>,
  variables: () => Variables | undefined,
) => {
  const [result, setResult] = createSignal<QueryState<Data>>({ fetching: false });

  createEffect(variables, (currentVariables) => {
    setResult({ fetching: currentVariables !== undefined });
    if (currentVariables === undefined) {
      return;
    }

    const subscription = urqlClient.query(query, currentVariables).subscribe(({ data, error, stale, hasNext }) => {
      setResult({ data, error, fetching: stale || hasNext });
    });
    return () => subscription.unsubscribe();
  });

  return result;
};
