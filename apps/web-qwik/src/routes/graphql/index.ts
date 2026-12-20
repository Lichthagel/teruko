import type { RequestHandler } from "@qwik.dev/router";
import { getYoga } from "server-graphql";

const yoga = getYoga({ Response });

export const onRequest: RequestHandler = async ({ request, send }) => send(await yoga.fetch(request));
