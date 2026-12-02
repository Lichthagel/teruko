import type { LucideIcon } from "@lucide/solid";
import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import { LoaderCircle } from "@lucide/solid";
import { Dynamic } from "@solidjs/web";
import styles from "client-css/m/taginput.module.scss";
import { urqlClient } from "client-graphql";
import { TagSuggestions } from "client-graphql/snippets";
import { createMemo, createSignal, For, latest, Show } from "solid-js";

const TagInput: Component<{
  icon?: LucideIcon;
  tagInput?: string;
  setTagInput?: (value: string) => void;
  clearOnSubmit?: boolean;
  onSubmit?: (value: string) => void;
  onEscape?: () => void;
}> = (props) => {
  const [tagInput, setInput] = createSignal(() => props.tagInput ?? "");
  const [activeSuggestion, setActiveSuggestion] = createSignal(0);

  const setTagInput = (value: string) => {
    setInput(value);
    setActiveSuggestion(0);
    props.setTagInput?.(value);
  };

  const result = createMemo(async () => {
    const query = tagInput();
    if (query.length < 3) {
      return;
    }

    const { data } = await urqlClient.query(TagSuggestions, { query }).toPromise();
    return { query, suggestions: data?.tagSuggestions ?? [] };
  }, { ssrSource: "client", loadingValue: undefined });

  // Keep the input responsive and show only suggestions for its current text.
  const currentResult = createMemo(() => latest(() => {
    const response = result();
    return response?.query === tagInput()
      ? response
      : undefined;
  }));
  const suggestions = createMemo(() => currentResult()?.suggestions ?? []);

  const handleSubmit = () => {
    const suggestion = suggestions()[activeSuggestion()];

    if (!suggestion) {
      return;
    }

    props.onSubmit?.(suggestion.slug);
    if (props.clearOnSubmit ?? true) {
      setTagInput("");
    }
    setActiveSuggestion(0);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();

        setActiveSuggestion((prev) => {
          if (prev < suggestions().length - 1) {
            return prev + 1;
          } else {
            return prev;
          }
        });

        break;
      }
      case "ArrowUp": {
        e.preventDefault();

        setActiveSuggestion((prev) => {
          if (prev > 0) {
            return prev - 1;
          } else {
            return 0;
          }
        });

        break;
      }
      case "Enter": {
        e.preventDefault();

        handleSubmit();

        break;
      }
      case "Escape": {
        e.preventDefault();

        setTagInput("");
        setActiveSuggestion(0);

        props.onEscape?.();

        break;
      }
    // No default
    }
  };

  const handleInput: JSX.InputEventHandler<HTMLInputElement, InputEvent> = (e) => {
    e.preventDefault();

    setTagInput(e.currentTarget.value);
  };

  return (
    <div class={styles["search-container"]}>
      <Show when={props.icon}>
        <Dynamic component={props.icon} class={styles.icon} />
      </Show>

      <input
        value={tagInput()}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        placeholder="Search..."
        type="text"
      />

      <Show when={latest(tagInput).length >= 3 && !currentResult()}>
        <div class={styles["suggestions-loading"]}>
          <LoaderCircle class={styles.icon} />
        </div>
      </Show>

      <Show when={suggestions().length > 0}>
        <ul class={styles["suggestions-container"]}>
          <For each={suggestions()}>
            {(suggestion, index) => (
              <li
                class={index() === activeSuggestion()
                  ? styles.active
                  : undefined}
                onClick={() => handleSubmit()}
                onMouseEnter={() => setActiveSuggestion(index())}
                style={{
                  "background-color": (index() === activeSuggestion() && suggestion.category && suggestion.category.color) || undefined,
                  "color": (index() !== activeSuggestion() && suggestion.category && suggestion.category.color) || undefined,
                }}
              >
                {suggestion.slug}
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>

  );
};

export default TagInput;
