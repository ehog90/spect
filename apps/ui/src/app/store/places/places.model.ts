export type PlacesStateModel = {
   hours: number;
   hiddenForumIds: string[];
   /** Only places at least this precise (their zoom); 0: every place. */
   minZoom: number;
};
