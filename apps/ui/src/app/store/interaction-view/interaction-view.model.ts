export type InteractionViewKind = 'mesh' | 'replay';

/** Line settings both views share; each view keeps its own copy. */
export type InteractionLineSettings = {
   /** Orbit the camera automatically. */
   autoRotate: boolean;
   /** Multiplier for the distance between user badges, i.e. the length of the lines between them. */
   badgeDistance: number;
   /** Overall line thickness multiplier. */
   edgeThickness: number;
   /** How strongly line thickness follows the interaction count (0 = uniform). */
   countInfluence: number;
};

export type MeshViewSettings = InteractionLineSettings & {
   /** Pull users who upvote each other into tight clusters. */
   clusterCliques: boolean;
   /** Highlight mutually up-/downvoting pairs. */
   bridgeLovedHated: boolean;
};

export type ReplayViewSettings = InteractionLineSettings & {
   /** Show the pulsating interaction arrows. */
   arrowsOn: boolean;
};

export type InteractionViewStateModel = {
   mesh: MeshViewSettings;
   replay: ReplayViewSettings;
};
