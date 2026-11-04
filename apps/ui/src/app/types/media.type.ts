export type LegacyMedia = {
   disqusMediaType: string;
   id: string;
   providerName: string;
   resolvedUrl: string;
   thumbnailUrl: string;
   title: string;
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

export type SelectableMedia = {
   media: Media;
   selected: boolean;
};
