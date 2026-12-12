import { getYoga } from "server-graphql";

const yogaApp = getYoga(undefined);

export default defineEventHandler(event => yogaApp.fetch(toWebRequest(event)));
