import type { ImagesResult } from "client-graphql/snippets";
import type { ReactEventHandler } from "react";
import { createFileRoute } from "@tanstack/react-router";
import styles from "client-css/m/imagepage.module.scss";
import { Image, Images } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createRequest, useClient, useQuery } from "urql";
import TagChip from "#/components/TagChip";

const ImagePage = () => {
  const { id } = Route.useParams();
  const navigate = Route.useNavigate();
  const client = useClient();
  type Edge = ImagesResult["images"]["edges"][number];
  const navigation = useMemo(() => createImageNavigation<Edge>(
    () => Number(id),
    id => navigate({
      to: "/$id",
      replace: true,
      resetScroll: false,
      params: {
        id: String(id),
      },
    }),
    async ({ tags, sort, page }) => {
      const cursor = page.edges.at(-1)?.cursor;
      if (!cursor) {
        throw new Error("Unable to load the next image.");
      }
      const oldest = sort === "OLDEST";
      const result = await client.executeQuery(createRequest(Images, {
        tags,
        after: oldest ? null : cursor,
        before: oldest ? cursor : null,
        first: oldest ? null : 20,
        last: oldest ? 20 : null,
        random: sort === "RANDOM",
      }), {
        requestPolicy: sort === "RANDOM"
          ? "network-only"
          : "cache-first",
      }).toPromise();
      if (result.error) {
        throw result.error;
      }
      if (!result.data) {
        throw new Error("Unable to load the next image.");
      }
      return {
        edges: result.data.images.edges,
        hasNextPage: oldest ? result.data.images.pageInfo.hasPreviousPage : result.data.images.pageInfo.hasNextPage,
      };
    },
  ), [client, id, navigate]);
  const progress = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot, navigation.getSnapshot);
  const navigationState = navigation.getState(progress);

  const [result] = useQuery({
    query: Image,
    variables: {
      id: Number.parseInt(id),
    },
  });

  const image = useMemo(() => result.data?.image, [result.data?.image]);
  const fileExt = useMemo(() => image?.filename.split(".").pop(), [image?.filename]);
  useEffect(() => {
    window.addEventListener("keydown", navigation.keydown);
    return () => {
      window.removeEventListener("keydown", navigation.keydown);
      navigation.dispose();
    };
  }, [navigation]);

  const scroll: ReactEventHandler<HTMLImageElement> = (e) => {
    (e.target as HTMLElement).scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  if (!image) {
    return "missing";
  }

  return (
    <div>
      <div className={styles.viewer} data-image-id={image.id} aria-busy={navigationState.loading}>
        {navigationState.canPrevious && <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick={() => void navigation.previous()}><ChevronLeft /></button>}
        {navigationState.canNext
          ? (
              <button type="button" aria-label="Next image" data-direction="next" onClick={() => void navigation.next()}>
                <img
                  alt={image.title ?? image.filename}
                  className={styles.image}
                  height={image.height}
                  onLoad={scroll}
                  src={`/img/${image.filename}`}
                  width={image.width}
                />
              </button>
            )
          : (
              <img
                alt={image.title ?? image.filename}
                className={styles.image}
                height={image.height}
                onLoad={scroll}
                src={`/img/${image.filename}`}
                width={image.width}
              />
            )}
        {navigationState.canNext && <button type="button" aria-label="Next image" data-direction="next" data-side-control="next" onClick={() => void navigation.next()}><ChevronRight /></button>}
        <span role="status">{navigationState.error}</span>
      </div>

      <div className="container">
        <div className={styles["meta-container"]}>
          <div className={styles["meta-title"]}>
            <h1>
              {image.title || "No title"}
            </h1>

            <span>
              Source:
              {" "}
              <a
                href={image.source ?? undefined}
                rel="noopener noreferrer"
                target="_blank"
              >
                {image.source}
              </a>
            </span>
          </div>

          <div className={styles["meta-rest"]}>
            <div className={styles["meta-dates"]}>
              <div>
                <span>Created At: </span>
                {image.createdAt.toLocaleString()}
              </div>
              <div>
                <span>Updated At: </span>
                {image.updatedAt.toLocaleString()}
              </div>
            </div>

            <a className={styles["meta-dlicon"]} href={`/${image.id}/original`}>
              <Download className={styles.icon} />
              <span>
                {fileExt}
              </span>
            </a>

            {!!fileExt && fileExt !== "avif" && (
              <a className={styles["meta-dlicon"]} href={`/${image.id}/avif`}>
                <Download className={styles.icon} />
                <span>
                  avif
                </span>
              </a>
            )}

            <a className={styles["meta-dlicon"]} href={`/${image.id}/webp`}>
              <Download className={styles.icon} />
              <span>
                webp
              </span>
            </a>
          </div>
        </div>

        <div className={styles.tags}>
          {image.tags?.map((tag) => {
            return (<TagChip key={tag.slug} tag={tag} />);
          })}
        </div>
      </div>
    </div>
  );
};

export const Route = createFileRoute("/$id")({ component: ImagePage });
