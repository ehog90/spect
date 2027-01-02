import type { IncomingMessage, ServerResponse } from 'node:http';

import { forums, threads, users, type MockThread } from './data.ts';
import { extendLiveWindow } from './live.ts';
import type { Comment, EssentialData, Thread, User } from './types.ts';
import { chronology, chronologyText, threadStats, userActivity } from './views.ts';

type Context = {
  url: URL;
  params: string[];
  req: IncomingMessage;
  res: ServerResponse;
};

type Route = [method: string, pattern: RegExp, handle: (context: Context) => unknown];

const HANDLED = Symbol('response already written');

const json = (res: ServerResponse, body: unknown, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

/** Server-sent events: one `data:` per item, then `done`, like the API's stream endpoints. */
const stream = (res: ServerResponse, items: unknown[]) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  for (const item of items) res.write(`data: ${JSON.stringify(item)}\n\n`);
  res.end('event: done\ndata: {}\n\n');
  return HANDLED;
};

const body = async <T>(req: IncomingMessage): Promise<T> => {
  let text = '';
  for await (const chunk of req) text += chunk;
  return JSON.parse(text) as T;
};

const limitOf = (url: URL, fallback: number) => Number(url.searchParams.get('limit')) || fallback;

/** The threads matching the text, newest first. */
function search(text: string): Thread[] {
  const needle = text.toLowerCase();
  return [...threads.values()]
    .map((t) => t.info)
    .filter((t) => t.cleanTitle.toLowerCase().includes(needle) || t.slug.includes(needle))
    .sort((a, b) => b.created.getTime() - a.created.getTime());
}

/** The thread list: most commented first. The time window is ignored, so there is always something to see. */
const list = ({ url }: Context) =>
  search(url.searchParams.get('search') ?? '')
    .sort((a, b) => b.commentCount - a.commentCount)
    .slice(0, limitOf(url, 100));

const withThread = (handle: (thread: MockThread, context: Context) => unknown) => (context: Context) => {
  const thread = threads.get(context.params[0]);
  if (!thread) {
    json(context.res, {}, 404);
    return HANDLED;
  }
  return handle(thread, context);
};

const allComments = (): Comment[] =>
  [...threads.values()]
    .flatMap((t) => t.comments)
    .sort((a, b) => b.commentBody.time.getTime() - a.commentBody.time.getTime());

const hasPlace = (c: Comment) => !!c.geo?.places.some((p) => p.geocoded);

/**
 * `minZoom` of the places endpoints, as the backend does it: only the places at least that precise (geocoded, not
 * approximate, zoom at least `minZoom`) are kept, and a comment without any is dropped. 0 or none: every place.
 */
const preciseEnough = (url: URL) => {
  const minZoom = Number(url.searchParams.get('minZoom')) || 0;
  return (comments: Comment[]): Comment[] =>
    minZoom <= 0
      ? comments
      : comments.flatMap((c) => {
          const places = (c.geo?.places ?? []).filter(
            (p) => p.geocoded && !p.approximate && p.zoom != null && p.zoom >= minZoom,
          );
          return places.length > 0 ? [{ ...c, geo: { ...c.geo!, places } }] : [];
        });
};

/** `/api/comments/places`: the comments of the last `hours` with a geocoded place, of `forumIds` (none: all). */
const located = (url: URL) => {
  const from = Date.now() - (Number(url.searchParams.get('hours')) || 24) * 3_600_000;
  const forumIds = url.searchParams.getAll('forumIds');
  return preciseEnough(url)(
    allComments()
      .filter((c) => c.commentBody.time.getTime() >= from && hasPlace(c))
      .filter((c) => forumIds.length === 0 || forumIds.includes(c.forumId)),
  ).slice(0, limitOf(url, 1000));
};

const regorings = (url: URL) =>
  allComments()
    .filter((c) => c.commentBody.message.raw.includes('Regor'))
    .slice(Number(url.searchParams.get('offset')) || 0)
    .slice(0, limitOf(url, 50));

const essential: EssentialData = {
  watchedForums: forums,
  regorTokens: [{ token: 'regor', tokenKind: 'CONTAINS' }],
  regorDoxTokens: [],
  regorExcludedTokens: [],
  regorAllTokens: [{ token: 'regor', tokenKind: 'CONTAINS' }],
  userNameCacheUpdating: false,
};

/** Hue from the user number, so every avatar differs. */
const avatar = (userName: string) => {
  const hue = (Number(userName.match(/\d+$/)?.[0] ?? 0) * 47) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><rect width="24" height="24" fill="hsl(${hue},55%,42%)"/><circle cx="12" cy="9" r="4.5" fill="#fff"/><path d="M4 24c0-5 3.6-8 8-8s8 3 8 8z" fill="#fff"/></svg>`;
};

const ROUTES: Route[] = [
  ['GET', /^\/api\/essential\/all$/, () => essential],
  ['GET', /^\/api\/watched-forums$/, () => forums],
  ['GET', /^\/api\/threads(\/today)?$/, list],
  ['GET', /^\/api\/threads\/search$/, ({ url }) => search(url.searchParams.get('searchString') ?? '')],
  [
    'GET',
    /^\/api\/threads\/search\/stream$/,
    ({ url, res }) => stream(res, search(url.searchParams.get('searchString') ?? '').slice(0, limitOf(url, 100))),
  ],
  ['GET', /^\/api\/threads\/(\d+)$/, withThread((thread) => thread.info)],
  [
    'GET',
    /^\/api\/threads\/(\d+)\/stats$/,
    withThread((thread, { url }) =>
      threadStats(
        thread,
        Number(url.searchParams.get('hours')) || 0,
        Number(url.searchParams.get('bucketMinutes')) || 10,
      ),
    ),
  ],
  [
    'GET',
    /^\/api\/threads\/(\d+)\/places$/,
    withThread((thread, { url }) =>
      preciseEnough(url)(
        thread.comments
          .filter(hasPlace)
          .sort((a, b) => b.commentBody.time.getTime() - a.commentBody.time.getTime()),
      ),
    ),
  ],
  [
    'GET',
    /^\/api\/threads\/(\d+)\/user-activity$/,
    withThread((thread, { url }) => userActivity(thread, Number(url.searchParams.get('bucketMinutes')) || 10)),
  ],
  [
    'GET',
    /^\/api\/threads\/chronology\/(\d+)$/,
    withThread((thread, { url }) =>
      chronology(thread, limitOf(url, 50), Number(url.searchParams.get('cursor')) || 0),
    ),
  ],
  [
    'GET',
    /^\/api\/threads\/chronology\/(\d+)\/txt$/,
    withThread((thread, { res }) => {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${thread.info.slug}.txt"`,
      });
      res.end(chronologyText(thread));
      return HANDLED;
    }),
  ],
  ['GET', /^\/api\/comments\/places$/, ({ url }) => located(url)],
  [
    'GET',
    /^\/api\/comments\/by-user\/([^/]+)\/places$/,
    ({ url, params }) =>
      preciseEnough(url)(
        allComments().filter((c) => c.commentBody.author.userId === decodeURIComponent(params[0]) && hasPlace(c)),
      ).slice(0, limitOf(url, 50)),
  ],
  ['GET', /^\/api\/comments\/last-regorings$/, ({ url }) => regorings(url)],
  ['GET', /^\/api\/comments\/last-regorings\/stream$/, ({ url, res }) => stream(res, regorings(url))],
  [
    'POST',
    /^\/api\/comments\/by-ids$/,
    async ({ req }) => {
      const { commentIds } = await body<{ commentIds: string[] }>(req);
      return allComments().filter((c) => commentIds.includes(c.commentBody.disqusId));
    },
  ],
  [
    'POST',
    /^\/api\/user-data\/user$/,
    async ({ req }): Promise<User[]> => {
      const { userIds } = await body<{ userIds: string[] }>(req);
      return users.filter((u) => userIds.includes(u.userId));
    },
  ],
  [
    'GET',
    /^\/api\/user-data\/search$/,
    ({ url }) => {
      const keyword = (url.searchParams.get('keyword') ?? '').toLowerCase();
      return users
        .filter((u) => `${u.lastKnownNames.displayName} ${u.lastKnownNames.userName}`.toLowerCase().includes(keyword))
        .slice(0, limitOf(url, 100));
    },
  ],
  [
    'GET',
    /^\/avatars\/(.+)\.jpg$/,
    ({ params, res }) => {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end(avatar(decodeURIComponent(params[0])));
      return HANDLED;
    },
  ],
];

const unmocked = new Set<string>();

export async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  for (const [method, pattern, route] of ROUTES) {
    const match = req.method === method && url.pathname.match(pattern);
    if (!match) continue;
    extendLiveWindow();
    try {
      const result = await route({ url, req, res, params: match.slice(1) });
      if (result !== HANDLED) json(res, result);
    } catch (error) {
      console.error(`${req.method} ${url.pathname} failed:`, error);
      json(res, {}, 500);
    }
    return;
  }
  const key = `${req.method} ${url.pathname}`;
  if (!unmocked.has(key)) {
    unmocked.add(key);
    console.warn(`Not mocked: ${key}`);
  }
  json(res, { message: 'Not mocked' }, 404);
}
