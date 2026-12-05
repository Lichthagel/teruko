import type { Component } from "solid-js";
import { createEffect, createMemo, Loading, Match, refresh, Switch } from "solid-js";
import { IMAGE_BY_FILENAME, TERUKO_BASE_URL } from "../constants";
import { clearToken, getToken } from "../token.js";
import { GMgraphql } from "../utils.js";

type Lookup = {
  id?: string;
  error?: string;
};

const Existing: Component<{ filename: string }> = (props) => {
  const result = createMemo<Lookup>(async () => {
    const filename = props.filename;
    const token = getToken();
    if (!token)
      return {};

    try {
      const { res, response } = await GMgraphql<{ imageByFilename: { id: string } | null }>(
        JSON.stringify({
          query: IMAGE_BY_FILENAME,
          variables: { filename },
        }),
        token,
      );
      if (res.status === 401) {
        clearToken();
        return {};
      }
      return {
        id: response.data?.imageByFilename?.id,
        error: response.errors?.[0]?.message,
      };
    } catch (error) {
      return {
        error: String(error),
      };
    }
  });

  createEffect(result, ({ id, error }) => {
    if (!id || error) {
      const retry = setTimeout(refresh, 5000, result);
      return () => clearTimeout(retry);
    }
    return undefined;
  });

  return (
    <div>
      <Loading fallback="...">
        <Switch fallback="missing">
          <Match when={result().error}>
            Error:
            {" "}
            {result().error}
          </Match>
          <Match when={result().id}>
            {id => (
              <a
                href={`${TERUKO_BASE_URL}/${id()}`}
                target="_blank"
                onClick={event => event.stopPropagation()}
              >
                {id()}
              </a>
            )}
          </Match>
        </Switch>
      </Loading>
    </div>
  );
};

export default Existing;
