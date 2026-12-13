export const needsGraphqlOrigin = (
  method: string | undefined,
  pathname: string | undefined,
  origin: string | string[] | null | undefined,
  contentType: string | null | undefined,
  fetchSite: string | string[] | null | undefined,
) => method === "POST"
  && pathname === "/graphql"
  && origin == null
  && fetchSite !== "cross-site"
  && contentType?.split(";", 1)[0]?.trim().toLowerCase() === "application/json";
