import type { RecentActiveUsersMessage } from '../../types/live-events.types.js';

export const DEFAULT_WINDOW_MINUTES = 15;

const MS_PER_MINUTE = 60_000;

export function parseWindowMinutes(value: string | undefined): number {
  if (value === undefined || value.trim() === '') {
    return DEFAULT_WINDOW_MINUTES;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_WINDOW_MINUTES;
}

// Keeps, for every forum, the latest activity time of each user. Updates only move forward.
export class ActiveUsersStore {
  private readonly activity = new Map<string, Map<string, number>>();

  constructor(
    readonly windowMinutes: number,
    private readonly now: () => number = Date.now,
  ) {}

  recordActivity(forumId: string, userId: string, activeAtMs: number): boolean {
    if (!Number.isFinite(activeAtMs) || activeAtMs < this.cutoff()) {
      return false;
    }
    let users = this.activity.get(forumId);
    if (!users) {
      users = new Map();
      this.activity.set(forumId, users);
    }
    const previous = users.get(userId);
    if (previous !== undefined && previous >= activeAtMs) {
      return false;
    }
    users.set(userId, activeAtMs);
    return true;
  }

  // Returns true when at least one user left the window.
  prune(): boolean {
    const cutoff = this.cutoff();
    let removed = false;
    for (const [forumId, users] of this.activity) {
      for (const [userId, activeAtMs] of users) {
        if (activeAtMs < cutoff) {
          users.delete(userId);
          removed = true;
        }
      }
      if (users.size === 0) {
        this.activity.delete(forumId);
      }
    }
    return removed;
  }

  seed(message: RecentActiveUsersMessage): void {
    for (const forum of message.forums) {
      for (const user of forum.users) {
        this.recordActivity(
          forum.forumId,
          user.userId,
          Date.parse(user.lastActiveAt),
        );
      }
    }
  }

  buildMessage(): RecentActiveUsersMessage {
    const cutoff = this.cutoff();
    const forums: RecentActiveUsersMessage['forums'] = [];
    const sortedForums = [...this.activity].sort(([a], [b]) =>
      compareStrings(a, b),
    );
    for (const [forumId, users] of sortedForums) {
      const activeUsers = [...users]
        .filter(([, activeAtMs]) => activeAtMs >= cutoff)
        .sort(
          ([userA, timeA], [userB, timeB]) =>
            timeB - timeA || compareStrings(userA, userB),
        )
        .map(([userId, activeAtMs]) => ({
          userId,
          lastActiveAt: new Date(activeAtMs).toISOString(),
        }));
      if (activeUsers.length > 0) {
        forums.push({ forumId, users: activeUsers });
      }
    }
    return {
      windowMinutes: this.windowMinutes,
      forums,
      updatedAt: new Date(this.now()).toISOString(),
    };
  }

  private cutoff(): number {
    return this.now() - this.windowMinutes * MS_PER_MINUTE;
  }
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
