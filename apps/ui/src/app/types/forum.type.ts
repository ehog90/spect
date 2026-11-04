export type WatchedForum = {
   disqusID: string;
   name?: string;
   deactivated?: boolean;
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
