import { ordinal, utcDateTime, utcDateTimeOffset } from '@ehog90/spect-common';

const HOUR_MS = 3_600_000;

/**
 * The timeline buckets of the vote statistics over [from, to): 1-hour buckets for windows up to 48 hours,
 * otherwise whole UTC days, contiguous from the bucket that holds `from`.
 */
export class VoteBuckets {
  readonly hours: number;
  readonly first: Date;
  readonly count: number;

  constructor(
    readonly from: Date,
    readonly to: Date,
  ) {
    if (from >= to) {
      throw new Error('from must be earlier than to.');
    }
    this.hours = to.getTime() - from.getTime() <= 48 * HOUR_MS ? 1 : 24;
    this.first =
      this.hours === 1
        ? new Date(
            Date.UTC(
              from.getUTCFullYear(),
              from.getUTCMonth(),
              from.getUTCDate(),
              from.getUTCHours(),
            ),
          )
        : new Date(
            Date.UTC(
              from.getUTCFullYear(),
              from.getUTCMonth(),
              from.getUTCDate(),
            ),
          );
    this.count = Math.max(
      1,
      Math.ceil((to.getTime() - this.first.getTime()) / HOUR_MS / this.hours),
    );
  }

  /** The bucket of a comment post time, clamped to the window. */
  indexOf(time: Date | null | undefined): number {
    const ms = time ? time.getTime() : -62135596800000;
    const index = Math.floor(
      (ms - this.first.getTime()) / HOUR_MS / this.hours,
    );
    return Math.min(Math.max(index, 0), this.count - 1);
  }

  startOf(index: number): Date {
    return new Date(this.first.getTime() + index * this.hours * HOUR_MS);
  }
}

/** One vote a user cast, as the projection of the voted comment. */
export type CastVote = {
  id?: string | null;
  t?: Date | null;
  f?: string | null;
  th?: string | null;
  tn?: string | null;
  tl?: string | null;
  a?: string | null;
  an?: string | null;
  up?: boolean | null;
};

/** One of a user's comments that received votes, with the voters of each direction. */
export type ReceivedVoteComment = {
  id?: string | null;
  t?: Date | null;
  f?: string | null;
  th?: string | null;
  tn?: string | null;
  tl?: string | null;
  up?: string[] | null;
  down?: string[] | null;
};

class Tally {
  up = 0;
  down = 0;

  get total(): number {
    return this.up + this.down;
  }

  add(up: number, down: number): void {
    this.up += up;
    this.down += down;
  }

  static get<T extends Tally>(
    tallies: Map<string, T>,
    key: string,
    create: () => T,
  ): T {
    let tally = tallies.get(key);
    if (!tally) {
      tally = create();
      tallies.set(key, tally);
    }
    return tally;
  }
}

class NamedTally extends Tally {
  constructor(readonly name: string | null) {
    super();
  }
}

class ThreadTally extends Tally {
  constructor(
    readonly name: string | null,
    readonly link: string | null,
    readonly forumId: string | null,
  ) {
    super();
  }
}

const byTotal = <T extends Tally>(a: [string, T], b: [string, T]) =>
  b[1].total - a[1].total || ordinal(a[0], b[0]);

const byTotalThenUp = <T extends Tally>(a: [string, T], b: [string, T]) =>
  b[1].total - a[1].total || b[1].up - a[1].up || ordinal(a[0], b[0]);

const forumsOf = (forums: Map<string, Tally>) =>
  [...forums.entries()].sort(byTotal).map(([forumId, tally]) => ({
    forumId,
    upvotes: tally.up,
    downvotes: tally.down,
  }));

const threadsOf = (threads: Map<string, ThreadTally>, max: number) =>
  [...threads.entries()]
    .sort(byTotal)
    .slice(0, max)
    .map(([threadId, tally]) => ({
      threadId,
      threadName: tally.name,
      threadLink: tally.link,
      forumId: tally.forumId,
      upvotes: tally.up,
      downvotes: tally.down,
    }));

const timelineOf = (window: VoteBuckets, buckets: Tally[]) =>
  buckets.map((bucket, i) => ({
    start: utcDateTimeOffset(window.startOf(i)),
    upvotes: bucket.up,
    downvotes: bucket.down,
  }));

/**
 * The reduce over the cast votes (newest comment first): only the counters and the first `commentLimit` comments
 * are kept, however many votes the window holds.
 */
export class CastVoteReducer {
  static readonly MAX_AUTHORS = 20;
  static readonly MAX_THREADS = 10;

  private readonly window: VoteBuckets;
  private readonly commentLimit: number;
  private readonly buckets: Tally[];
  private readonly authors = new Map<string, NamedTally>();
  private readonly forums = new Map<string, Tally>();
  private readonly threads = new Map<string, ThreadTally>();
  private readonly comments: {
    commentId: string | null;
    vote: string;
    time: string;
    forumId: string | null;
    threadId: string | null;
    authorUserId: string | null;
  }[] = [];
  private upvotes = 0;
  private downvotes = 0;
  private truncated = false;

  constructor(from: Date, to: Date, commentLimit: number) {
    this.window = new VoteBuckets(from, to);
    this.commentLimit = Math.max(0, commentLimit);
    this.buckets = Array.from({ length: this.window.count }, () => new Tally());
  }

  add(vote: CastVote | null | undefined): this {
    if (!vote) {
      return this;
    }
    const up = vote.up === true;
    if (up) {
      this.upvotes++;
    } else {
      this.downvotes++;
    }
    // The cursor is newest first, so the first name seen is the newest one.
    Tally.get(
      this.authors,
      vote.a ?? '',
      () => new NamedTally(vote.an ?? null),
    ).add(up ? 1 : 0, up ? 0 : 1);
    Tally.get(this.forums, vote.f ?? '', () => new Tally()).add(
      up ? 1 : 0,
      up ? 0 : 1,
    );
    Tally.get(
      this.threads,
      vote.th ?? '',
      () => new ThreadTally(vote.tn ?? null, vote.tl ?? null, vote.f ?? null),
    ).add(up ? 1 : 0, up ? 0 : 1);
    this.buckets[this.window.indexOf(vote.t)].add(up ? 1 : 0, up ? 0 : 1);
    if (this.comments.length < this.commentLimit) {
      this.comments.push({
        commentId: vote.id ?? null,
        vote: up ? 'up' : 'down',
        time: utcDateTime(vote.t),
        forumId: vote.f ?? null,
        threadId: vote.th ?? null,
        authorUserId: vote.a ?? null,
      });
    } else {
      this.truncated = true;
    }
    return this;
  }

  build(userId: string, voteFilter: string) {
    return {
      userId,
      from: utcDateTimeOffset(this.window.from),
      to: utcDateTimeOffset(this.window.to),
      vote: voteFilter,
      upvotes: this.upvotes,
      downvotes: this.downvotes,
      authorCount: this.authors.size,
      authors: [...this.authors.entries()]
        .sort(byTotalThenUp)
        .slice(0, CastVoteReducer.MAX_AUTHORS)
        .map(([authorUserId, tally]) => ({
          authorUserId,
          authorDisplayName: tally.name,
          upvotes: tally.up,
          downvotes: tally.down,
        })),
      forums: forumsOf(this.forums),
      threads: threadsOf(this.threads, CastVoteReducer.MAX_THREADS),
      bucketHours: this.window.hours,
      timeline: timelineOf(this.window, this.buckets),
      comments: this.comments,
      commentsTruncated: this.truncated,
    };
  }
}

/** The voters of one direction of a comment, each counted once. */
const distinctVoters = (voters: string[] | null | undefined): string[] => [
  ...new Set(
    (voters ?? []).filter((voter) => voter != null && voter.length > 0),
  ),
];

/**
 * The reduce over a user's voted comments (newest first): only the counters and the first `commentLimit` comments
 * are kept. The counterpart of {@link CastVoteReducer} for the votes a user received.
 */
export class ReceivedVoteReducer {
  static readonly MAX_VOTERS = 20;
  static readonly MAX_THREADS = 10;

  private readonly window: VoteBuckets;
  private readonly commentLimit: number;
  private readonly buckets: Tally[];
  private readonly voters = new Map<string, Tally>();
  private readonly forums = new Map<string, Tally>();
  private readonly threads = new Map<string, ThreadTally>();
  private readonly comments: {
    commentId: string | null;
    time: string;
    forumId: string | null;
    threadId: string | null;
    upvotes: number;
    downvotes: number;
  }[] = [];
  private commentCount = 0;
  private truncated = false;

  constructor(from: Date, to: Date, commentLimit: number) {
    this.window = new VoteBuckets(from, to);
    this.commentLimit = Math.max(0, commentLimit);
    this.buckets = Array.from({ length: this.window.count }, () => new Tally());
  }

  add(comment: ReceivedVoteComment | null | undefined): this {
    if (!comment) {
      return this;
    }
    const up = this.count(comment.up, true);
    const down = this.count(comment.down, false);
    if (up + down === 0) {
      return this;
    }
    this.commentCount++;
    Tally.get(this.forums, comment.f ?? '', () => new Tally()).add(up, down);
    Tally.get(
      this.threads,
      comment.th ?? '',
      () =>
        new ThreadTally(
          comment.tn ?? null,
          comment.tl ?? null,
          comment.f ?? null,
        ),
    ).add(up, down);
    this.buckets[this.window.indexOf(comment.t)].add(up, down);
    if (this.comments.length < this.commentLimit) {
      this.comments.push({
        commentId: comment.id ?? null,
        time: utcDateTime(comment.t),
        forumId: comment.f ?? null,
        threadId: comment.th ?? null,
        upvotes: up,
        downvotes: down,
      });
    } else {
      this.truncated = true;
    }
    return this;
  }

  private count(voters: string[] | null | undefined, up: boolean): number {
    if (!voters) {
      return 0;
    }
    const distinct = distinctVoters(voters);
    for (const voter of distinct) {
      Tally.get(this.voters, voter, () => new Tally()).add(
        up ? 1 : 0,
        up ? 0 : 1,
      );
    }
    return distinct.length;
  }

  build(userId: string, voteFilter: string) {
    return {
      userId,
      from: utcDateTimeOffset(this.window.from),
      to: utcDateTimeOffset(this.window.to),
      vote: voteFilter,
      upvotes: this.buckets.reduce((sum, bucket) => sum + bucket.up, 0),
      downvotes: this.buckets.reduce((sum, bucket) => sum + bucket.down, 0),
      commentCount: this.commentCount,
      voterCount: this.voters.size,
      voters: [...this.voters.entries()]
        .sort(byTotalThenUp)
        .slice(0, ReceivedVoteReducer.MAX_VOTERS)
        .map(([voterUserId, tally]) => ({
          voterUserId,
          upvotes: tally.up,
          downvotes: tally.down,
        })),
      forums: forumsOf(this.forums),
      threads: threadsOf(this.threads, ReceivedVoteReducer.MAX_THREADS),
      bucketHours: this.window.hours,
      timeline: timelineOf(this.window, this.buckets),
      comments: this.comments,
      commentsTruncated: this.truncated,
    };
  }
}

/** One direction of a vote balance: the partners and the buckets. */
export class VoteBalanceSide {
  readonly partners = new Map<string, Tally>();
  readonly buckets: Tally[];

  constructor(private readonly window: VoteBuckets) {
    this.buckets = Array.from({ length: window.count }, () => new Tally());
  }

  /** Folds one cast vote in (given side); the partner is the author of the voted comment. */
  addCast(vote: CastVote | null | undefined): this {
    if (vote) {
      this.add(vote.a ?? '', vote.up === true, vote.t);
    }
    return this;
  }

  /** Folds the voters of one of the user's comments in (received side). */
  addReceived(comment: ReceivedVoteComment | null | undefined): this {
    if (comment) {
      for (const voter of distinctVoters(comment.up)) {
        this.add(voter, true, comment.t);
      }
      for (const voter of distinctVoters(comment.down)) {
        this.add(voter, false, comment.t);
      }
    }
    return this;
  }

  private add(
    partner: string,
    up: boolean,
    time: Date | null | undefined,
  ): void {
    Tally.get(this.partners, partner, () => new Tally()).add(
      up ? 1 : 0,
      up ? 0 : 1,
    );
    this.buckets[this.window.indexOf(time)].add(up ? 1 : 0, up ? 0 : 1);
  }

  totals() {
    return {
      upvotes: this.buckets.reduce((sum, bucket) => sum + bucket.up, 0),
      downvotes: this.buckets.reduce((sum, bucket) => sum + bucket.down, 0),
      userCount: this.partners.size,
    };
  }
}

/** Given and received votes of one user side by side; each side is reduced on its own, then merged. */
export class VoteBalanceReducer {
  static readonly MAX_PARTNERS = 20;

  private readonly window: VoteBuckets;
  readonly given: VoteBalanceSide;
  readonly received: VoteBalanceSide;

  constructor(from: Date, to: Date) {
    this.window = new VoteBuckets(from, to);
    this.given = new VoteBalanceSide(this.window);
    this.received = new VoteBalanceSide(this.window);
  }

  build(userId: string, voteFilter: string) {
    const ids = [
      ...new Set([
        ...this.given.partners.keys(),
        ...this.received.partners.keys(),
      ]),
    ];
    const partners = ids.map((id) => ({
      userId: id,
      givenUpvotes: this.given.partners.get(id)?.up ?? 0,
      givenDownvotes: this.given.partners.get(id)?.down ?? 0,
      receivedUpvotes: this.received.partners.get(id)?.up ?? 0,
      receivedDownvotes: this.received.partners.get(id)?.down ?? 0,
    }));
    const total = (p: (typeof partners)[number]) =>
      p.givenUpvotes +
      p.givenDownvotes +
      p.receivedUpvotes +
      p.receivedDownvotes;
    return {
      userId,
      from: utcDateTimeOffset(this.window.from),
      to: utcDateTimeOffset(this.window.to),
      vote: voteFilter,
      given: this.given.totals(),
      received: this.received.totals(),
      partnerCount: partners.length,
      partners: partners
        .sort(
          (a, b) =>
            total(b) - total(a) ||
            b.givenUpvotes +
              b.receivedUpvotes -
              (a.givenUpvotes + a.receivedUpvotes) ||
            ordinal(a.userId, b.userId),
        )
        .slice(0, VoteBalanceReducer.MAX_PARTNERS),
      bucketHours: this.window.hours,
      timeline: Array.from({ length: this.window.count }, (_, i) => ({
        start: utcDateTimeOffset(this.window.startOf(i)),
        givenUpvotes: this.given.buckets[i].up,
        givenDownvotes: this.given.buckets[i].down,
        receivedUpvotes: this.received.buckets[i].up,
        receivedDownvotes: this.received.buckets[i].down,
      })),
    };
  }
}

/** The vote filter: `all` (or empty) = null, `up` = true, `down` = false; undefined when invalid. */
export const parseVoteFilter = (
  vote: string | null | undefined,
): boolean | null | undefined => {
  switch ((vote ?? 'all').trim().toLowerCase()) {
    case 'all':
    case '':
      return null;
    case 'up':
      return true;
    case 'down':
      return false;
    default:
      return undefined;
  }
};

export const voteFilterName = (upvotes: boolean | null): string =>
  upvotes === true ? 'up' : upvotes === false ? 'down' : 'all';
