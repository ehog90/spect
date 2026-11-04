# Thread search stream (SSE)

Backend release: `2026.11-1` (see `SpectBackend/CHANGELOG.MD`).

## Endpoint

`GET /api/threads/search/stream?searchString={text}&limit={n}`

- `searchString`: text matched case-insensitively against thread `CleanTitle` and `Slug`. An empty value returns only the `done` event.
- `limit`: maximum number of threads to send (default `100`).
- Response: `text/event-stream`.

The existing `GET /api/threads/search` endpoint is unchanged.

## Event format

Each thread is one default (unnamed) event whose `data` is the same JSON object the regular search returns:

```
data: {"cleanTitle":"...","slug":"...","created":"...", ...}

```

When all threads are sent, the server sends a named event and closes the response:

```
event: done
data: {}

```

## Angular client

`EventSource` cannot send custom headers and reconnects automatically when the server closes the connection. Listen for `done` and call `close()` yourself, otherwise the browser reconnects and repeats the search.

```ts
import { Observable } from 'rxjs';
import { Thread } from '@app/types/thread.type';

export function streamThreadSearch(searchString: string, limit = 100): Observable<Thread> {
  return new Observable<Thread>(observer => {
    const url = `/api/threads/search/stream?searchString=${encodeURIComponent(searchString)}&limit=${limit}`;
    const source = new EventSource(url);

    source.onmessage = (event: MessageEvent) => {
      observer.next(JSON.parse(event.data) as Thread);
    };

    source.addEventListener('done', () => {
      source.close();
      observer.complete();
    });

    source.onerror = () => {
      source.close();
      observer.error(new Error('Thread search stream failed'));
    };

    return () => source.close();
  });
}
```

Notes:
- Use `encodeURIComponent` on `searchString`, as shown.
- Unsubscribing closes the stream early. The teardown function does this.
- Run the callbacks inside `NgZone.runOutsideAngular` the same way `server-sent-events.service.ts` does if you want to avoid change detection on every thread.
- Check the property names in `Thread` against the JSON the backend returns; the regular search response uses the same shape.
