export type Thread = {
   cleanTitle: string;
   created: Date;
   forumId: string;
   link: string;
   signedLink: string;
   slug: string;
   threadId: string;
   title: string;
   commentCount: number;
   message: string;
};

/** One 10-minute activity bucket of a thread, as returned by `GET /api/threads/{id}/stats`. */
export type ThreadStatPoint = {
   /** ISO-8601 UTC start of the 10-minute window. */
   bucket: string;
   comments: number;
   /** Votes cast (up or down), bucketed by ingestion time. */
   votes: number;
   /** Downvotes only (a subset of `votes`); absent until the backend reports it. */
   downvotes?: number;
};
