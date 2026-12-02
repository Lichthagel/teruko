import type { Component } from "solid-js";
import { createEffect, createMemo, Loading, Match, refresh, Switch } from "solid-js";
import { IMAGE_BY_FILENAME, TERUKO_BASE_URL, TERUKO_BASIC_AUTH } from "../constants";
import { GMfetch } from "../utils";

type Lookup = {
  id?: string;
  error?: string;
};

const Existing: Component<{ filename: string }> = (props) => {
  const result = createMemo<Lookup>(async () => {
    const filename = props.filename;
    try {
      const res = await GMfetch(`${TERUKO_BASE_URL}/graphql`, {
        method: "POST",
        data: JSON.stringify({
          query: IMAGE_BY_FILENAME,
          variables: { filename },
        }),
        headers: {
          "Content-Type": "application/json",
          "Apollo-Require-Preflight": "true",
          ...(TERUKO_BASIC_AUTH
            ? { Authorization: `Basic ${TERUKO_BASIC_AUTH}` }
            : {}),
        },
      });

      const { data, errors } = JSON.parse(res.responseText) as {
        data?: { imageByFilename: { id: string } | null };
        errors?: { message: string }[];
      };
      return { id: data?.imageByFilename?.id, error: errors?.[0]?.message };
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
