import { ChronologyCursor } from '../../../common/utils/chronology-cursor';
import { cleanCommentText } from '../utils/comment-text-cleaner';
import { ordinal, utcDateTime } from '../utils/dotnet-json';
import { CommentRecord, ThreadRecord } from '../types/records';

export type ThreadDto = {
  threadId: string | null;
  title: string | null;
  link: string | null;
  forumId: string | null;
  slug: string | null;
  created: string;
  lastPush: string;
  commentCount: number;
};

export const toThreadDto = (thread: ThreadRecord): ThreadDto => ({
  threadId: thread.tId ?? null,
  title:
    thread.cT && thread.cT.trim().length > 0 ? thread.cT : (thread.ti ?? null),
  link: thread.l ?? null,
  forumId: thread.f ?? null,
  slug: thread.s ?? null,
  created: utcDateTime(thread.t),
  lastPush: utcDateTime(thread.lp),
  commentCount: thread.cc ?? 0,
});

/** A comment with only what is needed to read it; null fields are left out (as the .NET server wrote them). */
export type CompactComment = {
  id: string | null;
  time: string;
  authorUserId?: string;
  threadId?: string;
  text: string | null;
  images?: number;
};

export const toCompactComment = (
  comment: CommentRecord,
  withThread: boolean,
  forGeolocation = false,
): CompactComment => {
  const body = comment.comment;
  const authorUserId = forGeolocation ? null : (body?.author?.userId ?? null);
  const threadId =
    withThread && !forGeolocation ? (comment.thread?.threadId ?? null) : null;
  const images = forGeolocation ? null : (comment.images?.length ?? 0);
  return {
    id: body?.disqusId ?? null,
    time: utcDateTime(body?.time),
    ...(authorUserId !== null && { authorUserId }),
    ...(threadId !== null && { threadId }),
    text: forGeolocation
      ? cleanCommentText(body?.message?.raw)
      : (body?.message?.raw ?? null),
    ...(images !== null && { images }),
  };
};

/** Title of each thread of the comments, by thread ID (the first one seen). */
export const compactThreads = (
  comments: CommentRecord[],
): Record<string, string> => {
  const threads: Record<string, string> = {};
  for (const comment of comments) {
    const id = comment.thread?.threadId;
    const name = comment.thread?.name;
    if (id != null && name != null && !(id in threads)) {
      threads[id] = name;
    }
  }
  return threads;
};

/** Display name (else user name) of each author of the comments, by user ID (the first one seen). */
export const compactAuthors = (
  comments: CommentRecord[],
): Record<string, string> => {
  const authors: Record<string, string> = {};
  for (const comment of comments) {
    const author = comment.comment?.author;
    const id = author?.userId;
    const name = author?.displayName ?? author?.username;
    if (id != null && name != null && !(id in authors)) {
      authors[id] = name;
    }
  }
  return authors;
};

/** A top-level comment with every reply below it ($graphLookup), one row of a thread page. */
export type ChronologyRow = CommentRecord & { replies?: CommentRecord[] };

export type ChronologyNode = {
  comment: CommentRecord;
  children: ChronologyNode[];
};

const timeOf = (comment: CommentRecord): number =>
  comment.comment?.time?.getTime() ?? Number.MIN_SAFE_INTEGER;

/** The reply trees of a page's roots: replies newest first (then by Disqus ID, descending) at every level. */
export const buildChronologyPage = (
  roots: ChronologyRow[],
): ChronologyNode[] => {
  const byParent = new Map<string, CommentRecord[]>();
  for (const reply of roots.flatMap((root) => root.replies ?? [])) {
    if (reply.p) {
      const siblings = byParent.get(reply.p) ?? [];
      siblings.push(reply);
      byParent.set(reply.p, siblings);
    }
  }
  for (const siblings of byParent.values()) {
    siblings.sort(
      (a, b) =>
        timeOf(b) - timeOf(a) ||
        ordinal(b.comment?.disqusId ?? '', a.comment?.disqusId ?? ''),
    );
  }
  const build = (comment: CommentRecord): ChronologyNode => ({
    comment,
    children: (byParent.get(comment.comment?.disqusId ?? '') ?? []).map(build),
  });
  return roots.map(build);
};

export type ThreadCommentDto = {
  disqusId: string | null;
  parentDisqusId: string | null;
  depth: number;
  time: string;
  authorUserId: string | null;
  authorDisplayName: string | null;
  authorUserName: string | null;
  message: string | null;
  imageCount: number;
};

export type ThreadCommentsPage = {
  thread: ThreadDto | null;
  comments: ThreadCommentDto[];
  participants: { userId: string; commentCount: number }[] | null;
  nextCursor: string | null;
};

/** One page of a thread: the trees flattened depth-first, the participants most active first. */
export const toThreadCommentsPage = (
  thread: ThreadRecord,
  chronology: ChronologyNode[],
  participatedUsers: Map<string, number> | null,
  next: ChronologyCursor | null,
): ThreadCommentsPage => {
  const comments: ThreadCommentDto[] = [];
  const flatten = (
    node: ChronologyNode,
    parentId: string | null,
    depth: number,
  ) => {
    const body = node.comment.comment;
    comments.push({
      disqusId: body?.disqusId ?? null,
      parentDisqusId: parentId,
      depth,
      time: utcDateTime(body?.time),
      authorUserId: body?.author?.userId ?? null,
      authorDisplayName: body?.author?.displayName ?? null,
      authorUserName: body?.author?.username ?? null,
      message: body?.message?.raw ?? null,
      imageCount: node.comment.images?.length ?? 0,
    });
    for (const child of node.children) {
      flatten(child, body?.disqusId ?? null, depth + 1);
    }
  };
  for (const node of chronology) {
    flatten(node, null, 0);
  }
  const participants = participatedUsers
    ? [...participatedUsers.entries()]
        .sort(([a, countA], [b, countB]) => countB - countA || ordinal(a, b))
        .map(([userId, commentCount]) => ({ userId, commentCount }))
    : null;
  return {
    thread: toThreadDto(thread),
    comments,
    participants,
    nextCursor: next ? next.encode() : null,
  };
};

/** The 10-minute activity windows of a thread from `from` on, oldest first (keys like `2026-11-01T14:10Z`). */
export const threadStatPoints = (thread: ThreadRecord, from: Date) =>
  Object.entries(thread.st ?? {})
    .map(([key, bucket]) => ({
      bucket: new Date(key.replace(/Z$/, ':00Z')),
      stats: bucket,
    }))
    .filter((point) => point.bucket >= from)
    .sort((a, b) => a.bucket.getTime() - b.bucket.getTime())
    .map((point) => ({
      bucket: utcDateTime(point.bucket),
      comments: point.stats?.c ?? 0,
      votes: point.stats?.v ?? 0,
    }));
