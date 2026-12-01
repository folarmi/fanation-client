// src/hooks/useVault.ts
//
// Real against thirdparty-service's vault-controller — confirmed directly
// from thirdparty/docs (reachable at https://dev.fanation.app/api/v1/thirdparty/docs,
// same Accept: application/json gotcha as every other service's docs
// endpoint in this app). The spec's own `servers` entry is just `/api/v1`
// and every path ("/files/vault", "/kyc/init", "/waitlist/join", ...) has
// no "thirdparty" segment at all — that word only appears in the
// docs-serving URL, not the real routes. Confirmed against this app's own
// existing files/upload call (src/hooks/useMessaging.ts), which already
// hits that same no-prefix path successfully.
//
//   GET    files/vault?mediaType=&page=&size=  -> { items, page, size, totalElements, totalPages }
//   POST   files/vault/upload                   <- multipart { file } (single file, confirmed)
//   GET    files/vault/{id}
//   DELETE files/vault/{id}
//
// Envelope quirk, confirmed from a real response and the spec's own
// AppResponseVaultPageResponse/AppResponseVaultItemResponse/AppResponseBoolean
// schemas: every thirdparty-service response is { body, isSuccess, message,
// timestamp } — NOT the { data, success, ... } shape every other service in
// this app uses. The payload field is genuinely named "body" here, not
// "data" — first pass read `.data` by habit and got nothing back.
//
// Two things the old mock VaultPage invented that have no backing here at
// all, dropped rather than kept:
//   - "Used" / "Unused" status — VaultItemResponse has no such field.
//   - "Send as PPV message to VIP fans · 150 coins" — no endpoint anywhere
//     lets a vault item be sent as a paid message; there's no price field
//     on a vault item either.
//
// mediaType has no documented enum (just `type: string` on the query
// param) — never hardcode a taxonomy of allowed values here. VaultPage
// builds its filter chips from whatever mediaType strings are actually
// present in a fetched page, not a guessed list.

import { useQueryClient } from "@tanstack/react-query";
import api from "@/services/axios";
import { useInfiniteGetData } from "@/hooks/api/use-api";
import { useFileUpload } from "@/hooks/api/use-file-upoad";

export interface VaultItemResponse {
  id: number;
  mediaType?: string;
  resourceType?: string;
  url?: string;
  filename?: string;
  sizeBytes?: number;
  folder?: string;
  createdDate?: string;
}

/** VaultPageResponse uses `items`/`totalPages` (not the Spring Page
 *  `content`/`last`/`number` shape every other paginated list in this app
 *  returns) — useInfiniteGetData's own pagination-termination logic still
 *  works (it already falls back to a totalPages comparison when `number`
 *  is absent), callers here just flatten `page.body.items`, not
 *  `page.data.content`. */
export const useVaultItems = (mediaType?: string) =>
  useInfiniteGetData({
    url: `files/vault${mediaType ? `?mediaType=${encodeURIComponent(mediaType)}` : ""}`,
    queryKey: ["VaultItems", mediaType ?? "all"],
    pageSize: 24,
  });

/** Reuses the same useFileUpload hook files/upload already proved works
 *  (single-file form field named "file", matching the confirmed schema)
 *  rather than hand-rolling a second multipart mutation. */
export const useUploadVaultItem = (onUploaded?: () => void) => {
  const qc = useQueryClient();
  return useFileUpload({
    url: "files/vault/upload",
    // useFileUpload's own onSuccess fires on any 200, even a logical
    // failure (isSuccess: false) — guarded here so a failed upload that
    // still returned 200 doesn't invalidate the list or claim success.
    onSuccess: (data: any) => {
      if (!data?.isSuccess) return;
      qc.invalidateQueries({ queryKey: ["VaultItems"] });
      onUploaded?.();
    },
  });
};

export async function deleteVaultItem(id: number) {
  const res = await api.delete(`files/vault/${id}`);
  return res.data as { body?: boolean };
}
