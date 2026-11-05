// src/routes/studio/content.tsx
//
// Real-ified from the fully-mocked version (fake composer with its own
// cap/media/vis/price state, local-only drafts/sched/published arrays,
// S.addPost). The real PostComposer (same one feed.tsx uses) already has
// everything this page's fake composer faked — real media upload, the
// real accessType (Free/Paid) toggle, real scheduling via `scheduledFor`,
// and now real drafts via `published` — so it's reused here rather than
// re-implemented a second time.
//
// Drafts / Scheduled / Your content are all one real GET contents query
// each, scoped to this creator. `published` on CreateContent (confirmed
// from content-mgt's updated swagger) is the real draft/public switch —
// Drafts and Scheduled are both `published=false`, split client-side on
// whether `scheduledFor` is set (no `scheduledFor` = draft; a future one =
// scheduled, same "not yet live" bucket the backend already groups them
// into). `published=true` is "Your content". So both lists come off the
// same underlying query, fetched once.
//
// Not built: "publish a draft/scheduled post now" or editing one in place.
// PUT contents/{id} exists but takes the full CreateContent body as a
// replace, not a partial patch — reconstructing that correctly from a
// fetched RawContent (media, mentions, poll, etc.) without risking
// silently dropping a field is more than this pass covers. Removing one
// (DELETE contents/{id}, a real, simple, non-destructive-to-get-wrong
// endpoint) is wired instead, for both drafts and scheduled posts.

import { useState } from "react";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import { useCustomMutation } from "@/hooks/api/use-api";
import { useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/lib/ui";
import { PostComposer } from "@/components/post-composer";
import { PostCard } from "@/components/post-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfiniteLoader } from "@/components/infinite-loader";
import type { RawContent } from "@/lib/adapters/content";

function formatScheduledFor(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function ContentStudioPage() {
  const queryClient = useQueryClient();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myUsername = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const [removing, setRemoving] = useState<RawContent | null>(null);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["GetStudioUnpublished"], exact: false });
    queryClient.invalidateQueries({ queryKey: ["GetStudioPublished"], exact: false });
  };

  const {
    data: unpublishedData,
    isLoading: unpublishedLoading,
    fetchNextPage: fetchNextUnpublished,
    hasNextPage: hasMoreUnpublished,
    isFetchingNextPage: isFetchingUnpublished,
  } = useInfiniteGetData({
    url: `contents?creator=${encodeURIComponent(myUsername ?? "")}&published=false&sort=lastModifiedDate,desc`,
    queryKey: ["GetStudioUnpublished", myUsername ?? ""],
    enabled: !!myUsername,
    pageSize: 20,
  });
  const unpublished: RawContent[] = (
    unpublishedData?.pages?.flatMap((page: any) => page?.data?.content ?? []) ??
    []
  ).filter((post: RawContent | undefined): post is RawContent => !!post?.publicId);

  const drafts = unpublished.filter((post: any) => !post.scheduledFor);
  const scheduled = unpublished
    .filter((post: any) => !!post.scheduledFor)
    .sort(
      (a: any, b: any) =>
        new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    );

  const {
    data: publishedData,
    isLoading: publishedLoading,
    fetchNextPage: fetchNextPublished,
    hasNextPage: hasMorePublished,
    isFetchingNextPage: isFetchingPublished,
  } = useInfiniteGetData({
    url: `contents?creator=${encodeURIComponent(myUsername ?? "")}&published=true&sort=createdDate,desc`,
    queryKey: ["GetStudioPublished", myUsername ?? ""],
    enabled: !!myUsername,
    pageSize: 20,
  });
  const published: RawContent[] = (
    publishedData?.pages?.flatMap((page: any) => page?.data?.content ?? []) ??
    []
  ).filter((post: RawContent | undefined): post is RawContent => !!post?.publicId);

  const removeUnpublished = useCustomMutation({
    method: "delete",
    endpoint: `contents/${removing?.publicId}`,
    successMessage: () =>
      (removing as any)?.scheduledFor ? "Removed from schedule" : "Draft deleted",
    onSuccessCallback: () => {
      invalidateAll();
      setRemoving(null);
    },
  });

  return (
    <div className="content">
      <h1 className="display t32" style={{ marginBottom: 18 }}>Content studio</h1>
      <div className="grid gmain-14 gap16">
        <PostComposer
          onClose={() => {}}
          onPosted={invalidateAll}
          allowDraft
          framed
        />
        <div className="col gap16">
          <div className="card" style={{ padding: 18 }}>
            <div className="b7" style={{ marginBottom: 12 }}>
              Drafts · {drafts.length}
            </div>
            {unpublishedLoading && (
              <div className="muted t13">Loading…</div>
            )}
            {!unpublishedLoading && drafts.length === 0 && (
              <div className="muted t13">Nothing saved.</div>
            )}
            {drafts.map((post: any) => (
              <div
                key={post.publicId}
                className="row gap12"
                style={{ padding: "9px 0" }}
              >
                <div
                  className="feature-ic"
                  style={{ width: 36, height: 36, background: "var(--fill)" }}
                >
                  <Icon n="upload" s={16} c="var(--muted)" />
                </div>
                <div
                  className="grow b6 t14"
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {post.message?.trim() || "Untitled draft"}
                </div>
                <button
                  className="btn btn-ghost btn-sm"
                  aria-label="Delete draft"
                  onClick={() => setRemoving(post)}
                >
                  <Icon n="x" s={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="card" style={{ padding: 18 }}>
            <div className="b7" style={{ marginBottom: 12 }}>
              Scheduled · {scheduled.length}
            </div>
            {unpublishedLoading && (
              <div className="muted t13">Loading…</div>
            )}
            {!unpublishedLoading && scheduled.length === 0 && (
              <div className="muted t13">Nothing scheduled.</div>
            )}
            {scheduled.map((post: any) => (
              <div
                key={post.publicId}
                className="row gap12"
                style={{ padding: "9px 0" }}
              >
                <div
                  className="feature-ic"
                  style={{ width: 36, height: 36, background: "var(--fill)" }}
                >
                  <Icon n="cal" s={16} c="var(--muted)" />
                </div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div
                    className="b6 t14"
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {post.message || "Untitled post"}
                  </div>
                  <div className="muted t12">
                    {formatScheduledFor(post.scheduledFor) || "Scheduled"}
                  </div>
                </div>
                <button
                  className="btn btn-ghost btn-sm"
                  aria-label="Remove from schedule"
                  onClick={() => setRemoving(post)}
                >
                  <Icon n="x" s={14} />
                </button>
              </div>
            ))}
            <InfiniteLoader
              onLoadMore={fetchNextUnpublished}
              hasMore={hasMoreUnpublished}
              isLoading={isFetchingUnpublished}
            />
          </div>
        </div>
      </div>

      <div className="b7" style={{ margin: "22px 0 14px" }}>
        Your content · {published.length}
      </div>
      <div className="col gap16" style={{ maxWidth: 640 }}>
        {publishedLoading && (
          <div className="card row center" style={{ padding: 48 }}>
            <span className="muted t13">Loading…</span>
          </div>
        )}
        {!publishedLoading && published.length === 0 && (
          <div
            className="card col center gap8"
            style={{ padding: 48, textAlign: "center" }}
          >
            <div className="b7">Nothing published yet</div>
            <div className="muted t13">
              Posts you publish will show up here.
            </div>
          </div>
        )}
        {published.map((post) => (
          <PostCard key={post.publicId} raw={post} />
        ))}
        <InfiniteLoader
          onLoadMore={fetchNextPublished}
          hasMore={hasMorePublished}
          isLoading={isFetchingPublished}
        />
      </div>

      {removing && (
        <ConfirmDialog
          title={
            (removing as any)?.scheduledFor
              ? "Remove scheduled post"
              : "Delete draft"
          }
          message="This can't be undone."
          confirmLabel={removeUnpublished.isPending ? "Removing…" : "Remove"}
          isPending={removeUnpublished.isPending}
          onConfirm={() => removeUnpublished.mutate({})}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
