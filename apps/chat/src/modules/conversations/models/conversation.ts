import { KnownEntities } from '../../responses/types/saved-thread';

/** A Claude message as sent to the API and stored with a turn (the JSON the .NET SDK wrote). */
export type StoredMessage = { role: 'user' | 'assistant'; content: unknown };

/** A minimal async mutex: one turn of a conversation at a time. */
export class AsyncLock {
  private tail: Promise<void> = Promise.resolve();
  private held = 0;

  /** True while nobody holds or waits for the lock (the .NET `CurrentCount > 0`). */
  get free(): boolean {
    return this.held === 0;
  }

  async acquire(): Promise<() => void> {
    this.held++;
    let release!: () => void;
    const next = new Promise<void>((resolve) => (release = resolve));
    const previous = this.tail;
    this.tail = previous.then(() => next);
    await previous;
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.held--;
        release();
      }
    };
  }
}

export type TruncationSnapshot = {
  messages: StoredMessage[];
  turnMessageCounts: number[];
  turnCount: number;
  summary: string | null;
  summaryFromCommand: boolean;
};

/** A chat conversation: the message history sent to Claude and the threads the tools returned. */
export class Conversation {
  /** Held while a turn runs, so two requests cannot interleave messages of the same conversation. */
  readonly lock = new AsyncLock();
  readonly messages: StoredMessage[] = [];
  /** How many of {@link messages} each finished turn added, by turn index. */
  readonly turnMessageCounts: number[] = [];
  /** Threads seen in tool results. */
  readonly known = new KnownEntities();
  /** Short summary of the first prompt; null until the first turn has finished. */
  summary: string | null = null;
  /** The summary was written from a slash command's turn, so the next ordinary turn writes it again. */
  summaryFromCommand = false;
  /** Finished turns; also the index of the next one. */
  turnCount = 0;
  lastUsed = new Date();
  /** Set when the conversation is deleted, so a turn still running does not store it again. */
  deleted = false;

  constructor(
    readonly id: string,
    readonly createdAt: Date,
  ) {}

  /**
   * Drops the turn with `index` and every later one from memory, so the history ends before it. Returns what is
   * needed to undo it.
   */
  truncateTo(index: number): TruncationSnapshot {
    const snapshot: TruncationSnapshot = {
      messages: [...this.messages],
      turnMessageCounts: [...this.turnMessageCounts],
      turnCount: this.turnCount,
      summary: this.summary,
      summaryFromCommand: this.summaryFromCommand,
    };
    const dropped = this.turnMessageCounts
      .slice(index)
      .reduce((sum, count) => sum + count, 0);
    this.messages.splice(this.messages.length - dropped, dropped);
    this.turnMessageCounts.splice(index);
    this.turnCount = index;
    if (index === 0) {
      // The summary is the first prompt's: write it again for the edited one.
      this.summary = null;
    }
    return snapshot;
  }

  /** Puts back what {@link truncateTo} removed, when the edited turn failed. */
  restore(snapshot: TruncationSnapshot): void {
    this.messages.splice(0, this.messages.length, ...snapshot.messages);
    this.turnMessageCounts.splice(
      0,
      this.turnMessageCounts.length,
      ...snapshot.turnMessageCounts,
    );
    this.turnCount = snapshot.turnCount;
    this.summary = snapshot.summary;
    this.summaryFromCommand = snapshot.summaryFromCommand;
  }
}
