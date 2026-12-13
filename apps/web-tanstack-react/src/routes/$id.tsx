import { createFileRoute, useRouter } from "@tanstack/react-router";
import styles from "client-css/m/imagepage.module.css";
import { Image, loadNextImages } from "client-graphql/snippets";
import { createImageNavigation } from "client-virtual";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useClient, useQuery } from "urql";
import StatusBar from "#/components/status/StatusBar";
import TagChip from "#/components/TagChip";

const ImagePage = () => {
  const { id } = Route.useParams();
  const router = useRouter();
  const client = useClient();
  const navigation = useMemo(() => createImageNavigation(
    () => Number(router.state.matches.find(match => match.routeId === Route.id)?.params.id),
    id => router.navigate({
      to: "/$id",
      replace: true,
      resetScroll: false,
      params: {
        id: String(id),
      },
    }),
    loadNextImages(client),
  ), [client, router]);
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

  if (!image) {
    return (
      <>
        missing
        <StatusBar fetching={navigationState.loading || (result.fetching && navigation.isImageLoading(id, progress))} />
      </>
    );
  }

  return (
    <div>
      <div className={styles.viewer} data-image-id={image.id} aria-busy={navigationState.loading}>
        <div className={styles["image-action"]}>
          <img
            alt={image.title ?? image.filename}
            className={styles.image}
            height={image.height}
            onLoad={event => navigation.imageLoaded(image.id, event.currentTarget)}
            onError={() => navigation.imageSettled(image.id)}
            src={`/img/${image.filename}`}
            width={image.width}
          />
          {navigationState.canNext && <button className={styles["image-next"]} type="button" aria-label="Next image" data-direction="next" onClick={() => void navigation.next()} />}
        </div>
        {navigationState.canPrevious && <button type="button" aria-label="Previous image" data-direction="previous" data-side-control="previous" onClick={() => void navigation.previous()}><ChevronLeft /></button>}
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
      <StatusBar fetching={navigationState.loading || navigation.isImageLoading(image.id, progress)} />
    </div>
  );
};

export const Route = createFileRoute("/$id")({ component: ImagePage });
