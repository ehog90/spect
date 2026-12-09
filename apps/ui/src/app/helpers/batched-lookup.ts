import { Observable, ReplaySubject, Subject, buffer, auditTime, catchError, EMPTY, filter, mergeMap } from 'rxjs';

import { chunk, uniq } from './array-utils';

export type BatchedLookupOptions<V> = {
  /** Fetches the values of one chunk of ids with a single request. */
  fetch: (ids: string[]) => Observable<V[]>;
  keyOf: (value: V) => string;
  /** Value for ids the backend did not return. Without it such lookups complete empty. */
  missing?: (id: string) => V;
  /** Collects the ids requested within this window into the same request. */
  windowMs: number;
  chunkSize: number;
  /** Maximum number of parallel requests. */
  concurrency: number;
  ttlMs: number;
};

type Entry<V> = { result: ReplaySubject<V>; expiresAt: number };

/**
 * Resolves values by id with request batching, chunking, bounded concurrency and a TTL cache,
 * so N consumers asking for the same id cost one network lookup and one emission each.
 */
export class BatchedLookup<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly queue = new Subject<string>();

  constructor(private readonly options: BatchedLookupOptions<V>) {
    this.queue
      .pipe(
        buffer(this.queue.pipe(auditTime(options.windowMs))),
        filter((ids) => ids.length > 0),
        mergeMap((ids) => chunk(uniq(ids), options.chunkSize)),
        mergeMap((ids) => this.load(ids), options.concurrency),
      )
      .subscribe();
  }

  /** Emits the value once (served from cache when fresh) and completes. */
  public watch(id: string): Observable<V> {
    const now = Date.now();
    let entry = this.entries.get(id);

    if (!entry || entry.expiresAt <= now) {
      entry = { result: new ReplaySubject<V>(1), expiresAt: now + this.options.ttlMs };
      this.entries.set(id, entry);
      this.queue.next(id);
    }

    return entry.result.asObservable();
  }

  private load(ids: string[]): Observable<never> {
    this.pruneExpired();
    const pending = new Map(ids.map((id) => [id, this.entries.get(id)] as const));

    return this.options.fetch(ids).pipe(
      mergeMap((values) => {
        const byId = new Map(values.map((value) => [this.options.keyOf(value), value]));

        pending.forEach((entry, id) => {
          const value = byId.get(id) ?? this.options.missing?.(id);
          if (value !== undefined) entry?.result.next(value);
          entry?.result.complete();
        });

        return EMPTY;
      }),
      catchError(() => {
        // Drop the failed entries so the next watch() retries instead of serving a dead cache hit.
        pending.forEach((entry, id) => {
          entry?.result.complete();
          if (this.entries.get(id) === entry) this.entries.delete(id);
        });
        return EMPTY;
      }),
    );
  }

  private pruneExpired(): void {
    const now = Date.now();
    this.entries.forEach((entry, id) => {
      if (entry.expiresAt <= now) this.entries.delete(id);
    });
  }
}
