import type { GmResponseEvent, GmXmlhttpRequestOption } from "$";
import { GM_xmlhttpRequest } from "$";

export const applyToAllConstantlyDebounced = (
  selector: (el: Element) => NodeListOf<Element>,
  callback: (el: Element) => void,
  container: Element = document.body,
  delay = 50,
) => {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const apply = () => selector(container).forEach(callback);

  const observer = new MutationObserver(() => {
    if (timeout) {
      clearTimeout(timeout);
    }

    timeout = setTimeout(apply, delay);
  });

  observer.observe(container, {
    childList: true,
    subtree: true,
    attributeFilter: ["href"],
  });
  apply();
};

export const GMfetch = (url: string, options: Omit<GmXmlhttpRequestOption<"text", unknown>, "url" | "onload" | "onerror">) => {
  return new Promise<GmResponseEvent<"text", unknown>>((resolve, reject) => {
    GM_xmlhttpRequest({
      url,
      method: "GET",
      onload(res) {
        resolve(res);
      },
      onerror(event) {
        reject(event.error);
      },
      ...options,
    });
  });
};
