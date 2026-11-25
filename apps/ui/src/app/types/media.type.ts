export type LegacyMedia = {
   disqusMediaType: string;
   id: string;
   providerName: string;
   resolvedUrl: string;
   thumbnailUrl: string;
   title: string;
};

/** What is known about a displayed picture, used to find the links that point at it in the comment text. */
export type MediaLinkSource = {
   url?: string | null;
   thumbnailUrl?: string | null;
   name?: string | null;
};

export type MediaByForum = {
   forum: string;
   savedMediae: Media[];
};

export type Media = {
   resolvedUrl: string;
   isAnimated: boolean;
   name: string;
   lastTime: Date | string;
   authorId: string;
   size: number;
   commentsCount: number;
   lastForum: string;
   lastUserId: string;
   lastUserName: string;
   version?: number;
   path?: string;
};

/** Natural pixel size of a loaded picture. */
export type ImageSize = {
   width: number;
   height: number;
};

export type SelectableMedia = {
   media: Media;
   selected: boolean;
};

/** A point in grid-relative pixels, so a lasso stays valid while the page scrolls. */
export type LassoPoint = {
   x: number;
   y: number;
};

export type LassoRect = {
   x: number;
   y: number;
   width: number;
   height: number;
};
