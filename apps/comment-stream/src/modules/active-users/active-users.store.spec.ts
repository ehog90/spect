import { describe, expect, it } from 'vitest';
import {
  ActiveUsersStore,
  DEFAULT_WINDOW_MINUTES,
  parseWindowMinutes,
} from './active-users.store.js';

const NOW = Date.parse('2026-11-08T12:00:00.000Z');
const MINUTE = 60_000;

function createStore(clock: { now: number }, windowMinutes = 15) {
  return new ActiveUsersStore(windowMinutes, () => clock.now);
}

describe('parseWindowMinutes', () => {
  it('uses the default when the value is missing or blank', () => {
    expect(parseWindowMinutes(undefined)).toBe(DEFAULT_WINDOW_MINUTES);
    expect(parseWindowMinutes('')).toBe(DEFAULT_WINDOW_MINUTES);
    expect(parseWindowMinutes('   ')).toBe(DEFAULT_WINDOW_MINUTES);
  });

  it('accepts positive whole minutes', () => {
    expect(parseWindowMinutes('30')).toBe(30);
  });

  it.each(['abc', '0', '-5', '1.5'])(
    'falls back to the default for %s',
    (value) => {
      expect(parseWindowMinutes(value)).toBe(DEFAULT_WINDOW_MINUTES);
    },
  );
});

describe('ActiveUsersStore', () => {
  it('records new activity and ignores an older time for the same user', () => {
    const clock = { now: NOW };
    const store = createStore(clock);

    expect(store.recordActivity('f1', 'u1', NOW - MINUTE)).toBe(true);
    expect(store.recordActivity('f1', 'u1', NOW - 2 * MINUTE)).toBe(false);

    const message = store.buildMessage();
    expect(message.forums[0].users).toEqual([
      { userId: 'u1', lastActiveAt: new Date(NOW - MINUTE).toISOString() },
    ]);
  });

  it('moves a user forward when a newer comment arrives', () => {
    const clock = { now: NOW };
    const store = createStore(clock);

    store.recordActivity('f1', 'u1', NOW - 5 * MINUTE);
    expect(store.recordActivity('f1', 'u1', NOW - MINUTE)).toBe(true);
    expect(store.recordActivity('f1', 'u1', NOW - MINUTE)).toBe(false);
  });

  it('ignores activity outside the window and non-finite times', () => {
    const clock = { now: NOW };
    const store = createStore(clock);

    expect(store.recordActivity('f1', 'u1', NOW - 16 * MINUTE)).toBe(false);
    expect(store.recordActivity('f1', 'u1', Number.NaN)).toBe(false);
    expect(store.buildMessage().forums).toEqual([]);
  });

  it('prunes users who left the window and reports the change', () => {
    const clock = { now: NOW };
    const store = createStore(clock);
    store.recordActivity('f1', 'u1', NOW - 10 * MINUTE);
    store.recordActivity('f1', 'u2', NOW);

    clock.now = NOW + 6 * MINUTE;
    expect(store.prune()).toBe(true);
    expect(store.buildMessage().forums[0].users.map((u) => u.userId)).toEqual([
      'u2',
    ]);
    expect(store.prune()).toBe(false);
  });

  it('leaves out users past the window even before a prune', () => {
    const clock = { now: NOW };
    const store = createStore(clock);
    store.recordActivity('f1', 'u1', NOW);

    clock.now = NOW + 16 * MINUTE;
    expect(store.buildMessage().forums).toEqual([]);
  });

  it('sorts forums by id and users by latest activity, then by id', () => {
    const clock = { now: NOW };
    const store = createStore(clock);
    store.recordActivity('f2', 'u1', NOW);
    store.recordActivity('f1', 'u9', NOW - MINUTE);
    store.recordActivity('f1', 'u3', NOW);
    store.recordActivity('f1', 'u2', NOW);

    const message = store.buildMessage();

    expect(message.forums.map((forum) => forum.forumId)).toEqual(['f1', 'f2']);
    expect(message.forums[0].users.map((user) => user.userId)).toEqual([
      'u2',
      'u3',
      'u9',
    ]);
  });

  it('builds the message with the window and the current clock time', () => {
    const clock = { now: NOW };
    const store = createStore(clock, 30);

    expect(store.buildMessage()).toEqual({
      windowMinutes: 30,
      forums: [],
      updatedAt: new Date(NOW).toISOString(),
    });
  });

  it('restores state from a seeded message without moving times backwards', () => {
    const clock = { now: NOW };
    const store = createStore(clock);
    store.recordActivity('f1', 'u1', NOW);

    store.seed({
      windowMinutes: 15,
      forums: [
        {
          forumId: 'f1',
          users: [
            {
              userId: 'u1',
              lastActiveAt: new Date(NOW - 5 * MINUTE).toISOString(),
            },
            {
              userId: 'u2',
              lastActiveAt: new Date(NOW - 2 * MINUTE).toISOString(),
            },
          ],
        },
      ],
      updatedAt: new Date(NOW - MINUTE).toISOString(),
    });

    const users = store.buildMessage().forums[0].users;
    expect(users).toEqual([
      { userId: 'u1', lastActiveAt: new Date(NOW).toISOString() },
      { userId: 'u2', lastActiveAt: new Date(NOW - 2 * MINUTE).toISOString() },
    ]);
  });
});
