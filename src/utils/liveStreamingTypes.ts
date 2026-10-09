import type { Client } from "@stomp/stompjs";

export type ReactionType = "LIKE" | "LOVE" | "DISLIKE" | "LOL";

export interface ReactionCount {
  LIKE: number;
  LOVE: number;
  DISLIKE: number;
  LOL: number;
}

export interface LiveCreator {
  creatorId: string;
  sessionId: string;
  streamStartTime?: number;
}

export interface LiveNotification {
  creatorId: string;
}

export interface WebSocketContextType {
  isConnected: boolean;
  client: Client | null;
  liveCreators: Map<string, LiveCreator>;
  sendMessage: (destination: string, body: any) => void;
  isCreatorLive: (creatorId: string) => boolean;
  getLiveSession: (creatorId: string) => LiveCreator | undefined;
  refetchLiveHosts: () => void;
  removeCreatorFromLive: (creatorId: string) => void;
  lastEndedCreator: {
    creatorId: string;
    sessionId: string;
    timestamp: number;
  } | null;
}

export interface UseLiveStreamProps {
  sessionId: string;
  creatorId?: string;
  role: "HOST" | "VIEWER";
  enabled?: boolean;
}

export interface LiveComment {
  id: number;
  sessionID: string;
  message: string;
  user: string;
  userId?: string;
  username?: string;
  timestamp: number;
  sender?: string;
  clientMessageId?: string;
}

export interface LiveReaction {
  id: number | string;
  session: string;
  reactionType: ReactionType;
  user?: string;
  userId?: string;
  timestamp: number;
  sender?: string;
  count?: number;
}

export interface ChatMessage {
  id: number;
  user: string;
  username?: string;
  userId?: string;
  message: string;
  time: string;
  isComment?: boolean;
}

export interface FloatingReaction {
  id: string;
  type: ReactionType;
  x: number;
  y: number;
}
