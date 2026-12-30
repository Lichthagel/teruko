import type { Component } from "solid-js";
import { CircleAlert, CloudUpload, ExternalLink, LoaderCircle, RotateCcw, X } from "@lucide/solid";
import { customElement } from "@solidjs/element";
import { createEffect, createMemo, createSignal, Match, Show, Switch, untrack } from "solid-js";
import { TERUKO_BASE_URL } from "../constants";
import styles from "../style.css?inline";
import { findImage, uploadImage } from "../teruko";

type Props = {
  url: string | null;
};

const pendingUploads = new Set<string>();
// Set the shared document-level palette on the shadow host instead.
const shadowStyles = styles.replace(/:root\b/g, ":host");

const ImageActions: Component<{ url: string }> = (props) => {
  const url = untrack(() => props.url);
  const filename = new URL(url).pathname.split("/").at(-1) || "image.png";
  const [lookup, setLookup] = createSignal<{ id?: string; error?: string }>();
  const [lookupAttempt, setLookupAttempt] = createSignal(0);
  const [savedId, setSavedId] = createSignal<string>();
  const [progress, setProgress] = createSignal<string>();
  const [uploadError, setUploadError] = createSignal<string>();
  const [detailsOpen, setDetailsOpen] = createSignal(false);
  let actionButton: HTMLButtonElement | undefined;

  createEffect(() => [
    lookupAttempt(),
    savedId(),
  ] as const, ([, id]) => {
    if (id) {
      return;
    }

    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      const result = await findImage(filename).then(
        id => ({ id }),
        error => ({
          id: undefined,
          error: String(error),
        }),
      );
      if (active) {
        setLookup(result);
        if (!result.id) {
          retry = setTimeout(() => void check(), 5000);
        }
      }
    };

    void check();
    return () => {
      active = false;
      clearTimeout(retry);
    };
  });

  const imageId = () => savedId() ?? lookup()?.id;
  const error = () => imageId()
    ? undefined
    : uploadError() ?? lookup()?.error;
  const state = createMemo(() => {
    if (progress())
      return "uploading";
    if (imageId())
      return "saved";
    if (error())
      return "error";
    return lookup()
      ? "ready"
      : "checking";
  });
  const busy = () => state() === "checking" || state() === "uploading";
  const label = () => ({
    checking: "Checking Teruko...",
    ready: "Save to Teruko",
    uploading: progress(),
    saved: "Open in Teruko",
    error: "Show Teruko error",
  })[state()];

  const imageHref = (id: string) => `${TERUKO_BASE_URL}/${id}`;

  const save = async (open: boolean) => {
    if (pendingUploads.has(filename) || imageId() || progress()) {
      return;
    }

    pendingUploads.add(filename);
    setDetailsOpen(false);
    setUploadError(undefined);
    setProgress("Fetching metadata...");
    // Reserve the tab during the click, before the upload loses user activation.
    const tab = open
      ? window.open("about:blank", "_blank")
      : null;
    if (tab) {
      tab.opener = null;
    }
    try {
      const id = await uploadImage(url, filename, setProgress);
      setSavedId(id);
      if (tab && !tab.closed) {
        tab.location.replace(imageHref(id));
      }
    } catch (error) {
      tab?.close();
      setUploadError(String(error));
    } finally {
      pendingUploads.delete(filename);
      setProgress(undefined);
    }
  };

  const closeDetails = () => {
    setDetailsOpen(false);
    actionButton?.focus();
  };

  return (
    <div
      class="actions"
      data-state={state()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && detailsOpen() && error()) {
          event.stopPropagation();
          closeDetails();
        }
      }}
    >
      <span class="announcement" role="status">{label()}</span>
      <button
        ref={actionButton}
        class="action"
        type="button"
        aria-label={label()}
        aria-disabled={busy()
          ? "true"
          : undefined}
        aria-expanded={state() === "error"
          ? (detailsOpen()
              ? "true"
              : "false")
          : undefined}
        aria-controls={state() === "error" && detailsOpen()
          ? "teruko-error"
          : undefined}
        onClick={(event) => {
          if (busy())
            return;

          const id = imageId();
          if (id) {
            window.open(imageHref(id), "_blank", "noopener,noreferrer");
          } else if (error()) {
            setDetailsOpen(open => !open);
          } else {
            void save(event.shiftKey);
          }
        }}
      >
        <span class="action-label" aria-hidden="true">{label()}</span>
        <Switch>
          <Match when={busy()}><LoaderCircle class="spinner" size={18} aria-hidden="true" /></Match>
          <Match when={state() === "ready"}><CloudUpload size={18} aria-hidden="true" /></Match>
          <Match when={state() === "saved"}><ExternalLink size={18} aria-hidden="true" /></Match>
          <Match when={state() === "error"}><CircleAlert size={18} aria-hidden="true" /></Match>
        </Switch>
      </button>
      <Show when={state() === "error" && detailsOpen()}>
        <div class="details" id="teruko-error">
          <div class="details-header">
            <strong>
              {uploadError()
                ? "Save failed"
                : "Lookup failed"}
            </strong>
            <button type="button" class="dismiss" aria-label="Dismiss error details" onClick={closeDetails}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <p>{error()}</p>
          <button
            type="button"
            class="retry"
            onClick={(event) => {
              closeDetails();
              if (uploadError()) {
                void save(event.shiftKey);
              } else {
                setLookup(undefined);
                setLookupAttempt(attempt => attempt + 1);
              }
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Retry
          </button>
        </div>
      </Show>
    </div>
  );
};

export const defineActions = () => {
  customElement<Props>("teruko-actions", {
    url: null,
  }, props => (
    <>
      <style>{shadowStyles}</style>
      <Show when={props.url} keyed>
        {url => <ImageActions url={url} />}
      </Show>
    </>
  ));
};

export type ActionsElement = HTMLElement & Props;

declare global {
  // eslint-disable-next-line ts/consistent-type-definitions
  interface HTMLElementTagNameMap {
    "teruko-actions": ActionsElement;
  }
}
