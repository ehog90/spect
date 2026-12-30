export type WatchedForum = {
   disqusID: string;
   name?: string;
   deactivated?: boolean;
   /** The localizer looks for places in the forum's comments. */
   geolocatable?: boolean;
   visualData: VisualData;
};

export type VisualData = {
   backgroundColor: string;
   foregroundColor: string;
   icon?: string;
};

export type ForumAndCount = {
   forumId: string;
   count: number;
};
