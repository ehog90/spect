export type GlowCategory = 'loved' | 'hated' | 'engaged' | 'all';

/** Which forum visualization is active: static relations mesh or live replay. */
export type ForumView = 'mesh' | 'replay';

export type VoteStateModel = {
   daysBack: number;
   /** Max relations (and therefore profiles) drawn in the interaction graphs. */
   connectionLimit: number;
   // --- Persisted 3D mesh chart settings ---
   showUp: boolean;
   showDown: boolean;
   showReply: boolean;
   autoRotate: boolean;
   clusterCliques: boolean;
   bridgeLovedHated: boolean;
   glowCategory: GlowCategory | null;
   // --- Live replay settings ---
   forumView: ForumView;
   /** Trailing window (minutes) for the replay timeline. */
   replayMinutes: number;
};
