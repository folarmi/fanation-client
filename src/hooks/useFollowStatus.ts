// src/hooks/useFollowStatus.ts
//
// Is the signed-in user following this creator? Mirrors
// useSubscriptionStatus.ts's shape exactly, but against the newly-added
// follow endpoints (subscriptions/follow, /unfollow, /following) — a
// separate, free relationship from paid subscription status, which
// useSubscriptionStatus.ts still owns independently (the "Subscribed" tag
// on posts uses that one, unchanged).
//
// GET subscriptions/following?username= takes a username, not an email —
// unlike every other viewer-scoped query in this app, which key off
// userObject.email directly. There's no shortcut for "my own username" on
// the auth state itself (userObject only carries email/usid/role — see
// studio/live.tsx's identity-mismatch notes), so this fetches the viewer's
// own profile first to get it.
//
// ⚠️ Unconfirmed assumption: the response shape for GET .../following is
// typed as a generic AppResponse in the API spec (no concrete schema), so
// its actual `data` shape isn't documented. Handling the two shapes every
// other list endpoint in this app actually uses (paginated {content: []},
// or a flat array) — checked against real traffic, not guessed from thin
// air, but not confirmed for this specific endpoint either. Adjust the
// `following` extraction below if it turns out to be shaped differently.

import { useGetData } from "@/hooks/api/use-api";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchProfile } from "@/hooks/apiHooks";

export function useFollowStatus(creatorUsername: string) {
  const { userObject } = useAppSelector((s: RootState) => s.auth);
  const { data: myProfile } = useFetchProfile(userObject);
  const myUsername = (myProfile as { data?: { username?: string } } | undefined)
    ?.data?.username;

  const { data, isLoading } = useGetData({
    url: `subscriptions/following?username=${encodeURIComponent(myUsername ?? "")}`,
    queryKey: ["GetFollowing", myUsername],
    enabled: !!myUsername,
  });

  const payload = (data as { data?: unknown } | undefined)?.data;
  const following: Array<Record<string, unknown>> = Array.isArray(payload)
    ? (payload as Array<Record<string, unknown>>)
    : ((payload as { content?: Array<Record<string, unknown>> } | undefined)
        ?.content ?? []);

  const isFollowing = following.some((f) => {
    const direct = f?.username;
    const nested = (f?.creator as { username?: string } | undefined)?.username;
    return direct === creatorUsername || nested === creatorUsername;
  });

  return { isFollowing, isLoading };
}
