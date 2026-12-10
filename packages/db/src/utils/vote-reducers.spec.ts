import {
  CastVote,
  CastVoteReducer,
  parseVoteFilter,
  ReceivedVoteComment,
  ReceivedVoteReducer,
  VoteBalanceReducer,
} from './vote-reducers';

// Ported from SpectBackendTests (CastVoteReducerTests, ReceivedVoteReducerTests).
const FROM = new Date(Date.UTC(2026, 10, 30, 7, 30));
const TO = new Date(FROM.getTime() + 5 * 3_600_000);
const at = (minutes: number) => new Date(FROM.getTime() + minutes * 60_000);

const vote = (
  id: string,
  minutes: number,
  author: string,
  up: boolean,
  forum = 'f1',
  thread = 't1',
): CastVote => ({
  id,
  t: at(minutes),
  a: author,
  an: `${author}-name`,
  f: forum,
  th: thread,
  tn: `${thread}-title`,
  up,
});

const comment = (
  id: string,
  minutes: number,
  up: string[],
  down: string[],
  forum = 'f1',
  thread = 't1',
): ReceivedVoteComment => ({
  id,
  t: at(minutes),
  f: forum,
  th: thread,
  tn: `${thread}-title`,
  up,
  down,
});

const cast = (author: string, minutes: number, up: boolean): CastVote => ({
  id: `x${minutes}`,
  t: at(minutes),
  a: author,
  up,
});

describe('CastVoteReducer', () => {
  it('reduces every vote of the cursor', () => {
    // Newest first, as the cursor sorts it.
    const reducer = new CastVoteReducer(FROM, TO, 3);
    for (const v of [
      vote('c5', 280, 'a', true),
      vote('c4', 200, 'b', false, 'f2', 't2'),
      vote('c3', 100, 'a', true),
      vote('c2', 40, 'a', false),
      vote('c1', 0, 'c', true),
    ]) {
      reducer.add(v);
    }
    const result = reducer.build('voter', 'all');

    expect(result.upvotes).toBe(3);
    expect(result.downvotes).toBe(2);
    expect(result.authorCount).toBe(3);
    expect(result.authors[0].authorUserId).toBe('a');
    expect([result.authors[0].upvotes, result.authors[0].downvotes]).toEqual([
      2, 1,
    ]);
    expect(result.authors[0].authorDisplayName).toBe('a-name');
    expect(result.forums.map((f) => f.forumId)).toEqual(['f1', 'f2']);
    expect(result.threads[0].threadName).toBe('t1-title');
    expect(result.comments.map((c) => c.commentId)).toEqual(['c5', 'c4', 'c3']);
    expect(result.comments[1].vote).toBe('down');
    expect(result.commentsTruncated).toBe(true);
  });

  it('builds a gapless hourly timeline for short windows', () => {
    const result = new CastVoteReducer(FROM, TO, 10)
      .add(vote('c2', 60, 'a', false))
      .add(vote('c1', 0, 'a', true))
      .build('voter', 'all');

    expect(result.bucketHours).toBe(1);
    // 07:00 .. 12:00 → six hourly buckets starting at the floored hour.
    expect(result.timeline).toHaveLength(6);
    expect(result.timeline[0].start).toBe('2026-11-30T07:00:00+00:00');
    expect(result.timeline[0].upvotes).toBe(1);
    expect(result.timeline[1].downvotes).toBe(1);
    expect(
      result.timeline.reduce((sum, b) => sum + b.upvotes + b.downvotes, 0),
    ).toBe(2);
    expect(result.commentsTruncated).toBe(false);
    expect(result.from).toBe('2026-11-30T07:30:00+00:00');
  });

  it('uses daily buckets for long windows', () => {
    const result = new CastVoteReducer(
      FROM,
      new Date(FROM.getTime() + 5 * 86_400_000),
      10,
    ).build('voter', 'up');

    expect(result.bucketHours).toBe(24);
    expect(result.timeline).toHaveLength(6);
    expect(result.timeline[0].start).toBe('2026-11-30T00:00:00+00:00');
    expect(result.comments).toEqual([]);
    expect(result.vote).toBe('up');
  });
});

describe('ReceivedVoteReducer', () => {
  it('counts the voters of every comment', () => {
    const result = new ReceivedVoteReducer(FROM, TO, 2)
      .add(comment('c3', 280, ['a', 'b'], ['c']))
      .add(comment('c2', 200, [], ['c', 'c'], 'f2', 't2'))
      .add(comment('c1', 0, ['a', ''], []))
      .build('author', 'all');

    expect(result.upvotes).toBe(3);
    expect(result.downvotes).toBe(2);
    expect(result.commentCount).toBe(3);
    expect(result.voterCount).toBe(3);
    expect(result.voters.map((v) => v.voterUserId)).toEqual(['a', 'c', 'b']);
    expect([result.voters[0].upvotes, result.voters[0].downvotes]).toEqual([
      2, 0,
    ]);
    expect([result.voters[1].upvotes, result.voters[1].downvotes]).toEqual([
      0, 2,
    ]);
    expect(result.forums.map((f) => f.forumId)).toEqual(['f1', 'f2']);
    expect(result.threads[0].threadName).toBe('t1-title');
    expect(
      result.timeline.reduce((sum, b) => sum + b.upvotes + b.downvotes, 0),
    ).toBe(5);
    expect(result.comments.map((c) => c.commentId)).toEqual(['c3', 'c2']);
    expect([result.comments[0].upvotes, result.comments[0].downvotes]).toEqual([
      2, 1,
    ]);
    expect(result.commentsTruncated).toBe(true);
  });

  it('skips comments without counted votes', () => {
    const result = new ReceivedVoteReducer(FROM, TO, 10)
      .add(comment('c1', 0, [], []))
      .build('author', 'up');

    expect(result.commentCount).toBe(0);
    expect(result.comments).toEqual([]);
    expect(result.timeline).toHaveLength(6);
  });
});

describe('VoteBalanceReducer', () => {
  it('balances given and received per partner', () => {
    const reducer = new VoteBalanceReducer(FROM, TO);
    reducer.given
      .addCast(cast('a', 10, true))
      .addCast(cast('a', 70, false))
      .addCast(cast('b', 20, true));
    reducer.received.addReceived(comment('c1', 0, ['a', 'c'], ['b']));
    const result = reducer.build('me', 'all');

    expect(result.given).toEqual({ upvotes: 2, downvotes: 1, userCount: 2 });
    expect(result.received).toEqual({ upvotes: 2, downvotes: 1, userCount: 3 });
    expect(result.partnerCount).toBe(3);
    expect(result.partners.map((p) => p.userId)).toEqual(['a', 'b', 'c']);
    expect(result.partners[0]).toEqual({
      userId: 'a',
      givenUpvotes: 1,
      givenDownvotes: 1,
      receivedUpvotes: 1,
      receivedDownvotes: 0,
    });
    expect(result.timeline[0].givenUpvotes).toBe(2);
    expect(result.timeline[0].receivedUpvotes).toBe(2);
    expect(result.timeline[1].givenDownvotes).toBe(1);
  });
});

describe('parseVoteFilter', () => {
  it('reads all, up and down, ignoring case and spaces', () => {
    expect(parseVoteFilter(undefined)).toBeNull();
    expect(parseVoteFilter(' ALL ')).toBeNull();
    expect(parseVoteFilter('')).toBeNull();
    expect(parseVoteFilter('Up')).toBe(true);
    expect(parseVoteFilter('down')).toBe(false);
    expect(parseVoteFilter('sideways')).toBeUndefined();
  });
});
