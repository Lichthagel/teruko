import { getYoga } from "server-graphql";

const yogaApp = getYoga(undefined);

export default defineEventHandler(
  async (event) => {
    // Nitro's Bun preset routes requests through a Node.js compatibility shim
    // whose streams Yoga cannot consume as a request body, so rebuild a
    // standard Request from the event and call Yoga in Fetch API mode.
    const shim = event.req as unknown as {
      method: string;
      url: string;
      headers: Headers & Record<string, string | undefined>;
      body: BodyInit | null;
    };
    const request = new Request(new URL(shim.url, `http://${shim.headers.host ?? shim.headers.get("host") ?? "localhost"}`), {
      method: shim.method,
      headers: new Headers(shim.headers),
      body: shim.body ?? undefined,
    });

    return yogaApp(request);
  },
);
