import type { Thread } from '@ehog90/spect-entities';

import {
  jsonUnspecifiedDateTime,
  jsonUtcDateTime,
  MIN_DATE,
} from '../../../common/utils/dotnet-json';

/**
 * A date of a {@link SavedThread}: a value the .NET chat held as a UTC `DateTime` (from Mongo or an ISO string with
 * Z) or as `default(DateTime)` when it was unknown, which System.Text.Json writes without the Z.
 */
export type ThreadDate = { value: Date; utc: boolean };

const unknownDate = (): ThreadDate => ({ value: MIN_DATE, utc: false });

/**
 * A thread as the Spect API returns it in `/api/threads` (the .NET `SavedThread`): the threads of an answer and the
 * threads a conversation has seen in its tool results. Serialised with the same property names and order.
 */
export class SavedThread {
  threadId: string;
  cleanTitle: string | null = null;
  title: string | null = null;
  signedLink: string | null = null;
  message: string | null = null;
  link: string | null = null;
  created: ThreadDate = unknownDate();
  slug: string | null = null;
  forumId: string | null = null;
  lastPush: ThreadDate = unknownDate();
  commentCount = 0;

  constructor(init: Partial<SavedThread> & { threadId: string }) {
    Object.assign(this, init);
  }

  toJSON() {
    const date = (d: ThreadDate) =>
      d.utc ? jsonUtcDateTime(d.value) : jsonUnspecifiedDateTime(d.value);
    return {
      threadId: this.threadId,
      cleanTitle: this.cleanTitle,
      title: this.title,
      signedLink: this.signedLink,
      message: this.message,
      link: this.link,
      created: date(this.created),
      slug: this.slug,
      forumId: this.forumId,
      lastPush: date(this.lastPush),
      commentCount: this.commentCount,
    };
  }

  /** The BSON document of `knownThreads` (the field names of the `threads` collection). */
  toDocument(): Thread {
    return {
      tId: this.threadId,
      cT: this.cleanTitle,
      ti: this.title,
      sL: this.signedLink,
      me: this.message,
      l: this.link,
      t: this.created.value,
      s: this.slug,
      f: this.forumId,
      lp: this.lastPush.value,
      cc: this.commentCount,
    } as Thread;
  }

  /** A thread of `knownThreads` as stored; dates read back from Mongo are UTC. */
  static fromDocument(document: Partial<Thread>): SavedThread {
    const date = (value: unknown): ThreadDate =>
      value instanceof Date
        ? { value, utc: true }
        : { value: MIN_DATE, utc: true };
    return new SavedThread({
      threadId: document.tId ?? '',
      cleanTitle: document.cT ?? null,
      title: document.ti ?? null,
      signedLink: document.sL ?? null,
      message: document.me ?? null,
      link: document.l ?? null,
      created: date(document.t),
      slug: document.s ?? null,
      forumId: document.f ?? null,
      lastPush: date(document.lp),
      commentCount: typeof document.cc === 'number' ? document.cc : 0,
    });
  }
}

/** Threads seen in the tool results of one conversation, by thread ID. */
export class KnownEntities {
  readonly threads = new Map<string, SavedThread>();
}
