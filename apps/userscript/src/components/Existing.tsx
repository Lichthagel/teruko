import type { Component } from "solid-js";
import { createEffect, createSignal, Match, Switch } from "solid-js";
import { IMAGE_BY_FILENAME, TERUKO_BASE_URL, TERUKO_BASIC_AUTH } from "../constants";
import { GMfetch } from "../utils";

type Lookup = {
  id?: string;
  error?: string;
  loading?: boolean;
};

const Existing: Component<{ filename: string }> = (props) => {
  const [result, setResult] = createSignal<Lookup>({ loading: true });

  createEffect(() => props.filename, (filename) => {
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const lookup = async () => {
      setResult({ loading: true });
      let next: Lookup;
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
        next = { id: data?.imageByFilename?.id, error: errors?.[0]?.message };
      } catch (error) {
        next = {
          error: String(error),
        };
      }

      if (!active) {
        return;
      }
      setResult(next);
      if (!next.id || next.error) {
        retry = setTimeout(lookup, 5000);
      }
    };

    void lookup();
    return () => {
      active = false;
      clearTimeout(retry);
    };
  });

  return (
    <div>
      <Switch fallback="missing">
        <Match when={result().error}>
          Error:
          {" "}
          {result().error}
        </Match>
        <Match when={result().loading}>
          ...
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
    </div>
  );
};

export default Existing;
