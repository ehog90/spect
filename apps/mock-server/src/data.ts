import type { Comment, CommentGeo, StreamingTimeWindow, Thread, User, Vote, WatchedForum } from './types.ts';

const MINUTE = 60_000;

/** A vote as `votesWithTime` keeps it: the live `Vote` payload plus when it was ingested. */
export type TimedVote = Vote & { time: Date };

export type MockThread = {
  info: Thread;
  comments: Comment[];
  votes: TimedVote[];
};

// Seeded, so every start shows the same data (shifted to the current time).
let seed = 42;
export function random(max: number): number {
  seed = (seed * 48271) % 2147483647;
  return seed % max;
}
const pick = <T>(items: readonly T[]): T => items[random(items.length)];
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE);

export const forums: WatchedForum[] = [
  { disqusID: 'mock-kek', name: 'Kék Hírek', aiPipeline: { geolocation: true }, visualData: { backgroundColor: '#1f4e8c', foregroundColor: '#ffffff' } },
  { disqusID: 'mock-piros', name: 'Piros Portál', aiPipeline: { geolocation: true }, visualData: { backgroundColor: '#8c1f2b', foregroundColor: '#ffffff' } },
  { disqusID: 'mock-zold', name: 'Zöld Lap', visualData: { backgroundColor: '#1f6b45', foregroundColor: '#ffffff' } },
];

const NAMES = [
  'Kovács Péter', 'Nagy Anna', 'Jinks', 'Hosszú Nevű Felhasználó Aki Nem Fér Ki Egy Sorban', 'troll42',
  'Szabó Gábor', 'Mézga Géza', 'Vak Bottyán', 'csendes_olvasó', 'Törölt Tamás', 'Tóth Eszter', 'Kiss Józsi',
];
const LABELS: Record<number, string> = { 1: 'gyanús-bot', 4: 'troll', 11: 'figyelt' };

export const users: User[] = Array.from({ length: 60 }, (_, i) => {
  const userId = String(100_000 + i);
  const displayName = NAMES[i] ?? `Felhasználó ${i + 1}`;
  return {
    userId,
    lastKnownNames: { displayName, userName: `mock_user_${i}` },
    customName: i === 2 ? 'Jinks bácsi' : null,
    label: LABELS[i] ?? null,
    blocked: i === 4,
    disqusBlocked: i === 4 ? { type: 'LARGE', since: ago(3000) } : null,
    flagbot: i === 1,
    status: i === 9 ? 'DELETED' : 'ALIVE',
    about: null,
    joinDate: ago(60 * 24 * (100 + i * 13)),
    lastSeen: ago(i),
    updated: ago(i * 7),
    benchmark: { at: ago(60), reputation: 1 + (i % 9) / 4, likes: i * 31, posts: i * 17 },
    benchmarkHistory: [],
    activityByForum: {},
    hourlyStatistics: {
      userId,
      ianaTimeZoneId: 'Europe/Budapest',
      allComments: 0,
      dailyActivity: [],
      maxCommentCount: 0,
    },
  };
});

const PHRASES = [
  'Ez azért elég meredek állítás.', 'Forrás?', 'Teljesen egyetértek.', 'Már megint ugyanaz a lemez.',
  'A cikk nem ezt írja, olvasd el még egyszer.', 'Haha, ezt nem gondoltam volna.', 'Regor, figyelsz?',
  'Tíz éve is ezt ígérték.', 'Szerintem várjuk meg a hivatalos adatokat.', 'Ennyi erővel bármit mondhatnánk.',
];

type MockPlace = [label: string, lat: number, lon: number, address: string, zoom: number];

const PLACES: MockPlace[] = [
  ['Bakács tér', 47.4828, 19.0722, 'Bakács tér, Ferencváros, IX. kerület, Budapest, 1092, Magyarország', 17],
  ['Lánchíd', 47.4991, 19.0436, 'Széchenyi Lánchíd, Budapest, Magyarország', 16],
  ['Debrecen', 47.5316, 21.6273, 'Debrecen, Hajdú-Bihar vármegye, Magyarország', 12],
  ['Balaton', 46.8302, 17.7340, 'Balaton, Magyarország', 9],
  ['Bécs', 48.2084, 16.3725, 'Wien, Österreich', 11],
  ['Szeged', 46.2530, 20.1414, 'Szeged, Csongrád-Csanád vármegye, 6720, Magyarország', 12],
  ['Kolozsvár', 46.7712, 23.6236, 'Cluj-Napoca, Cluj, România', 12],
  ['Pécs', 46.0727, 18.2323, 'Pécs, Baranya vármegye, Magyarország', 12],
];

/** Every fourth comment names one or two places, the rest none; deterministic, so `random` is not consumed. */
function mockGeo(n: number): CommentGeo | undefined {
  if (n % 4 !== 0) return undefined;
  const count = n % 12 === 0 ? 2 : 1;
  const places = Array.from({ length: count }, (_, i) => {
    const [label, lat, lon, address, zoom] = PLACES[(n / 4 + i * 3) % PLACES.length];
    // A little apart, so the markers of the same place do not cover one another.
    const jitter = ((n * 7) % 11) / 2000;
    return { label, zoom, approximate: n % 20 === 0, geocoded: { lat: lat + jitter, lon: lon - jitter, address } };
  });
  return { at: null, places };
}

let sequence = 0;
export function newComment(thread: MockThread, time: Date, author: User, parent?: Comment): Comment {
  const id = String(7_000_000_000 + ++sequence);
  const raw = pick(PHRASES);
  const comment: Comment = {
    forumId: thread.info.forumId,
    threadBody: {
      threadId: thread.info.threadId,
      name: thread.info.cleanTitle,
      link: thread.info.link,
      created: thread.info.created,
      slug: thread.info.slug,
    },
    commentBody: {
      disqusId: id,
      time,
      author: { userId: author.userId, ...author.lastKnownNames },
      message: { raw, formatted: `<p>${raw}</p>`, hash: id },
    },
    parentCommentId: parent?.commentBody.disqusId ?? null,
    unsavedMedia: [],
    images: null,
    votesData: { upvotes: [], downvotes: [] },
    geo: thread.info.forumId === 'mock-zold' ? undefined : mockGeo(sequence),
  };
  thread.comments.push(comment);
  thread.info.commentCount = thread.comments.length;
  return comment;
}

export function newVote(thread: MockThread, time: Date, voter: User, comment: Comment, value: 1 | -1): TimedVote | null {
  const { upvotes, downvotes } = comment.votesData;
  if (upvotes.includes(voter.userId) || downvotes.includes(voter.userId)) {
    return null;
  }
  (value === 1 ? upvotes : downvotes).push(voter.userId);
  const vote: TimedVote = {
    forumId: comment.forumId,
    threadId: thread.info.threadId,
    commentId: comment.commentBody.disqusId,
    voteId: String(++sequence),
    vote: value,
    votePrev: 0,
    voterUserId: voter.userId,
    recipientUserId: comment.commentBody.author.userId,
    time,
  };
  thread.votes.push(vote);
  return vote;
}

/** A few users comment much more than the rest, as in real threads. */
export function pickAuthor(): User {
  return random(3) === 0 ? users[random(6)] : pick(users);
}

type Seed = {
  title: string;
  forumId: string;
  /** Minutes before now. */
  created: number;
  /** Minutes before now of the last activity. */
  quietFor?: number;
  comments: number;
  votes: number;
  message?: string;
  streamed?: [from: number, to: number][];
};

const SEEDS: Seed[] = [
  {
    title: 'Parlamenti vita a költségvetésről: percről percre követjük az ellenzéki felszólalásokat',
    forumId: 'mock-kek',
    created: 300,
    comments: 240,
    votes: 700,
    message: 'Élő tudósítás a parlamentből, a hozzászólásokat a mock szerver folyamatosan bővíti.',
    streamed: [[285, 200], [95, 0]],
  },
  { title: 'Drágul a kenyér', forumId: 'mock-piros', created: 420, quietFor: 30, comments: 90, votes: 260, streamed: [[400, 300]] },
  { title: 'Megnyílt az új híd', forumId: 'mock-zold', created: 200, quietFor: 10, comments: 45, votes: 80 },
  { title: 'Időjárás: havazás a hétvégén', forumId: 'mock-kek', created: 1500, quietFor: 600, comments: 25, votes: 40 },
  { title: 'Senki sem szólt még hozzá', forumId: 'mock-zold', created: 15, comments: 0, votes: 0 },
];

function generate(seedData: Seed, index: number): MockThread {
  const threadId = String(9_000_001 + index);
  const slug = `mock_thread_${index + 1}`;
  const thread: MockThread = {
    info: {
      threadId,
      forumId: seedData.forumId,
      cleanTitle: seedData.title,
      title: `${seedData.title} | Mock`,
      slug,
      link: `https://example.com/${slug}`,
      signedLink: `https://example.com/${slug}`,
      message: seedData.message ?? '',
      created: ago(seedData.created),
      commentCount: 0,
    },
    comments: [],
    votes: [],
  };
  if (seedData.streamed) {
    thread.info.streamingTimeWindows = seedData.streamed.map(
      ([from, to]): StreamingTimeWindow => ({ from: ago(from).toISOString(), to: ago(to).toISOString() }),
    );
  }

  const span = seedData.created - (seedData.quietFor ?? 0);
  const times = Array.from({ length: seedData.comments }, () => seedData.created - random(Math.max(1, span))).sort(
    (a, b) => b - a,
  );
  for (const minutes of times) {
    const parent = thread.comments.length && random(2) ? pick(thread.comments.slice(-20)) : undefined;
    newComment(thread, ago(minutes), pickAuthor(), parent);
  }
  for (let i = 0; i < seedData.votes && thread.comments.length; i++) {
    const comment = pick(thread.comments);
    const time = new Date(Math.min(Date.now(), comment.commentBody.time.getTime() + random(45) * MINUTE));
    const troll = comment.commentBody.author.userId === users[4].userId;
    newVote(thread, time, pickAuthor(), comment, random(troll ? 2 : 6) === 0 || (troll && random(3)) ? -1 : 1);
  }
  return thread;
}

export const threads = new Map(SEEDS.map((s, i) => [String(9_000_001 + i), generate(s, i)]));

/** The thread that the live simulation writes to. */
export const liveThread = threads.get('9000001')!;
