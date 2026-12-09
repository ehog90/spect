import { CommentRecord, ThreadRecord } from '../types/records';

type Node = { comment: CommentRecord; children: Node[] };

const timeOf = (comment: CommentRecord): number =>
  comment.comment?.time?.getTime() ?? Number.MIN_SAFE_INTEGER;

/**
 * The reply tree of a thread's comments: top-level comments newest first, the replies of each newest first. The
 * sorts are stable, so comments posted at the same time keep the order they were read in (as LINQ's OrderBy).
 */
export const initTree = (comments: CommentRecord[]): Node[] => {
  const byParent = new Map<string, CommentRecord[]>();
  for (const comment of comments) {
    if (comment.p) {
      const siblings = byParent.get(comment.p) ?? [];
      siblings.push(comment);
      byParent.set(comment.p, siblings);
    }
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => timeOf(b) - timeOf(a));
  }
  const build = (comment: CommentRecord): Node => ({
    comment,
    children: (byParent.get(comment.comment?.disqusId ?? '') ?? []).map(build),
  });
  return comments
    .filter((comment) => !comment.p)
    .sort((a, b) => timeOf(b) - timeOf(a))
    .map(build);
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** `yyyy-MM-dd HH:mm` in UTC. */
const minutes = (date: Date): string =>
  `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
  `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;

/** `yyyy-MM-dd HH:mm:ss` in UTC. */
const seconds = (date: Date): string =>
  `${minutes(date)}:${pad(date.getUTCSeconds())}`;

/**
 * The compact, AI-friendly text of a thread (the same as the API's `chronology/{threadId}/txt` download): a header,
 * then one `[time] author: message` line per comment, replies indented by two spaces per level.
 */
export const buildThreadText = (
  thread: ThreadRecord,
  threadId: string,
  comments: CommentRecord[],
  now: Date,
): string => {
  const title = thread.cT ?? thread.ti ?? threadId;
  const forum = thread.f ?? 'unknown';
  const lines: string[] = [
    `# AI CONTEXT: Threaded comment discussion export. Thread: "${title}" | Forum: ${forum} | Exported: ${seconds(now)} UTC. Each line starts with [timestamp] author: message. Two spaces of indentation per reply level; indented comments are replies to the nearest less-indented comment above them.`,
    `Thread: ${title}`,
    `Forum: ${forum}`,
    `URL: ${thread.l ?? ''}`,
    `Exported: ${seconds(now)} UTC`,
    '-'.repeat(80),
  ];
  const append = (node: Node, depth: number) => {
    const body = node.comment.comment;
    const author =
      body?.author?.displayName ?? body?.author?.username ?? 'Unknown';
    const time = body ? minutes(body.time ?? new Date(-62135596800000)) : '?';
    const message = (body?.message?.raw ?? '')
      .replace(/\r/g, '')
      .replace(/\n/g, ' ');
    lines.push(`${' '.repeat(depth * 2)}[${time}] ${author}: ${message}`);
    for (const child of node.children) {
      append(child, depth + 1);
    }
  };
  for (const node of initTree(comments)) {
    append(node, 0);
  }
  return lines.map((line) => `${line}\n`).join('');
};
