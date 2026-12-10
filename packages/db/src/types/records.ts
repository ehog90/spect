/** The documents of `comments-all` as the thread and vote tools read them (lean, every field optional). */
export type CommentRecord = {
  forum?: string | null;
  p?: string | null;
  comment?: {
    disqusId?: string | null;
    time?: Date | null;
    message?: { raw?: string | null } | null;
    author?: {
      username?: string | null;
      displayName?: string | null;
      userId?: string | null;
    } | null;
  } | null;
  thread?: {
    threadId?: string | null;
    name?: string | null;
    link?: string | null;
  } | null;
  images?: unknown[] | null;
};

/** A root comment with its replies, as the thread chronology aggregation returns it. */
export type ChronologyRow = CommentRecord & { replies?: CommentRecord[] };

/** The documents of `threads` (lean, every field optional). */
export type ThreadRecord = {
  tId?: string | null;
  cT?: string | null;
  ti?: string | null;
  l?: string | null;
  t?: Date | null;
  s?: string | null;
  f?: string | null;
  lp?: Date | null;
  cc?: number | null;
  st?: Record<string, { c?: number | null; v?: number | null }> | null;
};
