// src/components/reaction-counter.tsx
//
// Ported from the old project's ReactionCounter — same logic (only show
// reaction types with count > 0), new design: the `glass onart` pill
// treatment already used elsewhere on the live stage (viewer-count chip,
// likes chip) instead of Tailwind's bg-gray-900/80 pill.
//
// REACTION_EMOJIS was imported from "@/utils/helperTwo" in the old project
// — an unconfirmed path in this one, so it's inlined here instead of
// guessed at. Move it back out to a shared constant if you'd rather.

import type { ReactionCount, ReactionType } from "@/utils/types";

const REACTION_EMOJIS: Record<ReactionType, string> = {
  LIKE: "👍",
  LOVE: "❤️",
  DISLIKE: "👎",
  LOL: "😂",
};

export function ReactionCounter({ counts }: { counts: ReactionCount }) {
  const active = (Object.keys(counts) as ReactionType[]).filter(
    (type) => counts[type] > 0,
  );

  if (active.length === 0) return null;

  return (
    <div className="row gap6">
      {active.map((type) => (
        <span
          key={type}
          className="glass onart row gap4"
          style={{ padding: "5px 9px", borderRadius: 999 }}
        >
          <span style={{ fontSize: 15, lineHeight: 1 }}>
            {REACTION_EMOJIS[type]}
          </span>
          <span className="b7 t13">{counts[type]}</span>
        </span>
      ))}
    </div>
  );
}
