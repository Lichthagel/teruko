import type { Component } from "solid-js";
import { Save } from "@lucide/solid";
import styles from "client-css/m/tag.module.scss";
import { urqlClient } from "client-graphql";
import { TagEdit, UpdateTag } from "client-graphql/snippets";
import { createSignal, Match, Switch } from "solid-js";
import { useQuery } from "../../hooks/useQuery";
import Button from "../common/Button";
import Checkbox from "../common/Checkbox";
import Input from "../common/Input";
import Select from "../common/Select";
import SkeletonLoader from "../common/SkeletonLoader";

export type TagEditSectionProps = {
  slug: string;
  afterUpdate?: (newSlug?: string) => void;
};

const TagEditSection: Component<TagEditSectionProps> = (props) => {
  const result = useQuery(TagEdit, () => ({ slug: props.slug }));
  const [slugInputValue, setSlugInputValue] = createSignal(() => props.slug);
  const [categoryInputValue, setCategoryInputValue] = createSignal(() => result().data?.tag?.category?.slug);
  const [approvedInputValue, setApprovedInputValue] = createSignal(() => result().data?.tag?.approved ?? false);
  const [saving, setSaving] = createSignal(false);

  const updateTag = async () => {
    setSaving(true);
    try {
      const { data } = await urqlClient.mutation(UpdateTag, {
        slug: props.slug,
        newSlug: slugInputValue(),
        category: categoryInputValue(),
        approved: approvedInputValue(),
      }).toPromise();
      if (data?.updateTag) {
        props.afterUpdate?.(data.updateTag.slug);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h1>Meta</h1>
      <Switch>
        <Match when={result().fetching}>
          <SkeletonLoader />
        </Match>
        <Match when={result().data}>
          {data => (
            <div class={styles.content}>
              <div class={styles.row}>
                <Input value={slugInputValue()} setValue={setSlugInputValue} />
                <Select
                  options={data().tagCategories.map(v => v.slug) ?? []}
                  value={categoryInputValue()}
                  setValue={setCategoryInputValue}
                />
              </div>
              <div class={styles.row}>
                <Checkbox checked={approvedInputValue()} setChecked={setApprovedInputValue} label="approved" />
                <Button
                  style={{ "flex-grow": 0 }}
                  icon={Save}
                  disabled={saving()}
                  onClick={(e) => {
                    e.preventDefault();
                    updateTag();
                  }}
                />
              </div>
            </div>
          )}
        </Match>
      </Switch>
    </>
  );
};

export default TagEditSection;
