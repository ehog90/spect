export type GlowCategory = 'loved' | 'hated' | 'engaged' | 'all';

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
};
