import { component$ } from "@qwik.dev/core";
import { DocumentHeadTags, RouterOutlet, useQwikRouter } from "@qwik.dev/router";
import { Nav } from "./components/nav";
import "client-css/global.css";

export default component$(() => {
  useQwikRouter();
  return (
    <>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="data:," />
        <DocumentHeadTags />
      </head>
      <body>
        <Nav />
        <RouterOutlet />
      </body>
    </>
  );
});
