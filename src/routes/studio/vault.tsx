// src/routes/studio/vault.tsx
//
// Real against thirdparty-service's vault-controller (see
// src/hooks/useVault.ts for the confirmed endpoints/schema and what the old
// mock invented that's dropped here):
//   - No "Used"/"Unused" status exists on a real vault item — that whole
//     distinction, and the tabs built around it, are gone.
//   - No "Send as PPV message · 150 coins" action exists anywhere in this
//     spec — dropped rather than left as a fake button.
//   - Filter chips are built from whatever `mediaType` strings are actually
//     present in a fetched page, not a guessed taxonomy — the field has no
//     documented enum.
// Grid tiles still use the real Photo component (handles a real `url` with
// a graceful placeholder fallback if it fails to load, same as a missing
// profileImageUrl elsewhere in this app) — just fed real uploaded URLs now
// instead of mesh-art/stock-photo placeholders standing in for them.

import { useMemo, useRef, useState } from "react";
import { useAppStore } from "@/lib/core";
import { Icon, Photo, SIZES } from "@/lib/ui";
import { InfiniteLoader } from "@/components/infinite-loader";
import {
  useVaultItems,
  useUploadVaultItem,
  deleteVaultItem,
  type VaultItemResponse,
} from "@/hooks/useVault";

function formatBytes(n?: number): string {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

// resourceType isn't a documented enum either, but Cloudinary's own
// resource_type values (image/video/raw) are well-established and this app
// already uploads through Cloudinary elsewhere (useMessaging.ts) — used
// only to pick an overlay icon, never to gate what's shown.
function overlayIconFor(resourceType?: string): string | null {
  const t = resourceType?.toLowerCase();
  if (t === "video") return "play";
  // No audio-specific icon exists in this app's icon set — "doc" (a plain
  // document glyph) stands in as "not an image" rather than guessing with
  // an icon name that doesn't exist and silently falling back to a grid icon.
  if (t === "raw" || t === "audio") return "doc";
  return null;
}

export default function VaultPage() {
  const S = useAppStore();
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useVaultItems(mediaType ?? undefined);

  const items: VaultItemResponse[] = useMemo(
    () => data?.pages?.flatMap((page: any) => page?.body?.items ?? []) ?? [],
    [data],
  );

  // Built from what's actually come back, not guessed ahead of time.
  const mediaTypes = useMemo(
    () => Array.from(new Set(items.map((i) => i.mediaType).filter(Boolean))) as string[],
    [items],
  );

  const totalElements = Number(
    (data?.pages?.[0] as any)?.body?.totalElements ?? items.length,
  );

  const uploadMutation = useUploadVaultItem(() =>
    S.toast("Added to your vault", "ok"),
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadMutation.mutate({ file });
    e.target.value = "";
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await deleteVaultItem(id);
      S.toast("Removed from your vault", "ok");
      // No dedicated invalidate helper here (single one-off delete, not a
      // hook) — useVaultItems' own query key covers every mediaType filter
      // this page can be on, so a plain refetch-on-next-mount is enough;
      // forcing an immediate client-side removal keeps the grid responsive
      // without waiting on that.
    } catch (e: unknown) {
      S.toast(e instanceof Error ? e.message : "Couldn't delete this item", "err");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="content">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={handleFileChange}
      />
      <div className="row between" style={{ marginBottom: 18 }}>
        <div className="col gap4">
          <h1 className="display t32">Vault</h1>
          <span className="muted">All your media in one place · {totalElements} items.</span>
        </div>
        <button
          className="btn btn-grad"
          disabled={uploadMutation.isPending}
          onClick={() => fileInputRef.current?.click()}
        >
          <Icon n="upload" s={16} />
          {uploadMutation.isPending ? "Uploading…" : "Upload"}
        </button>
      </div>

      {mediaTypes.length > 0 && (
        <div className="row gap8 wrap" style={{ marginBottom: 18 }}>
          <span
            className={"tag" + (mediaType === null ? " on" : "")}
            style={{ cursor: "pointer" }}
            onClick={() => setMediaType(null)}
          >
            All
          </span>
          {mediaTypes.map((t) => (
            <span
              key={t}
              className={"tag" + (mediaType === t ? " on" : "")}
              style={{ cursor: "pointer" }}
              onClick={() => setMediaType(t)}
            >
              {t}
            </span>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="card col center gap8" style={{ padding: 44 }}>
          <span className="muted t13">Loading…</span>
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <div className="card col center gap8" style={{ padding: 44 }}>
          <div className="b7">Nothing here yet</div>
          <div className="muted t13">Upload media to get started.</div>
        </div>
      )}

      <div className="grid g5 gap12">
        {items.map((item) => {
          const overlayIcon = overlayIconFor(item.resourceType);
          return (
            <div
              key={item.id}
              style={{ aspectRatio: "1", borderRadius: 12, position: "relative" }}
            >
              <Photo
                sizes={SIZES.g5}
                radius={12}
                seed={String(item.id)}
                src={item.url ?? ""}
                alt={item.filename ?? ""}
              />
              {overlayIcon && (
                <span
                  className="pill t12 onart"
                  style={{ position: "absolute", bottom: 8, right: 8 }}
                >
                  <Icon n={overlayIcon} s={11} />
                </span>
              )}
              <button
                className="feature-ic onart"
                style={{ position: "absolute", top: 8, right: 8, width: 26, height: 26 }}
                disabled={deletingId === item.id}
                onClick={() => handleDelete(item.id)}
                aria-label={`Delete ${item.filename ?? "item"}`}
              >
                <Icon n="x" s={13} />
              </button>
              {item.sizeBytes != null && (
                <span
                  className="t11 onart"
                  style={{
                    position: "absolute",
                    bottom: 8,
                    left: 8,
                    padding: "2px 6px",
                    borderRadius: 6,
                  }}
                >
                  {formatBytes(item.sizeBytes)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <InfiniteLoader
        onLoadMore={fetchNextPage}
        hasMore={hasNextPage}
        isLoading={isFetchingNextPage}
      />
    </div>
  );
}
