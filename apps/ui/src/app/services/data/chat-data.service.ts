import { Injectable } from '@angular/core';
import type { ChatEvent, ChatResponse } from '@app/types/chat.type';
import { Observable } from 'rxjs';

const CHAT_URL = '/api/chat';

/**
 * Client of the `spect-chat` service. The answer streams as Server-Sent Events over a `POST`, which `EventSource`
 * cannot send, so the stream is read with `fetch`.
 */
@Injectable({
   providedIn: 'root',
})
export class ChatDataService {
   /**
    * Sends one message and streams the answer. The observable completes after `done` and errors with a message that
    * can be shown to the user. Unsubscribing cancels the answer; the server then keeps nothing from the turn.
    */
   public send(message: string, conversationId: string | null): Observable<ChatEvent> {
      return new Observable<ChatEvent>((observer) => {
         const abort = new AbortController();
         let finished = false;

         const handle = (name: string, data: unknown): void => {
            const payload = data as Record<string, unknown>;
            switch (name) {
               case 'conversation':
                  observer.next({ type: 'conversation', conversationId: String(payload['conversationId']) });
                  break;
               case 'tool':
                  observer.next({
                     type: 'tool',
                     id: String(payload['id']),
                     name: String(payload['name']),
                     status: payload['status'] as 'started' | 'succeeded' | 'failed',
                  });
                  break;
               case 'text':
                  observer.next({ type: 'text', delta: String(payload['delta'] ?? '') });
                  break;
               case 'done':
                  finished = true;
                  observer.next({ type: 'done', response: data as ChatResponse });
                  observer.complete();
                  break;
               case 'error':
                  finished = true;
                  observer.error(new Error(String(payload['message'] ?? 'Ismeretlen hiba történt.')));
                  break;
            }
         };

         const run = async (): Promise<void> => {
            const response = await fetch(CHAT_URL, {
               method: 'POST',
               headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
               body: JSON.stringify({ message, conversationId }),
               signal: abort.signal,
            });
            if (!response.ok || !response.body) {
               const body = (await response.json().catch(() => null)) as { error?: string } | null;
               throw new Error(body?.error ?? `A chat szolgáltatás hibát adott (${response.status}).`);
            }

            const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
            let buffer = '';
            for (;;) {
               const { value, done } = await reader.read();
               if (done) break;
               // Normalise CRLF so the blank line between events is always "\n\n".
               buffer += value.replace(/\r\n/g, '\n');
               let end: number;
               while ((end = buffer.indexOf('\n\n')) !== -1) {
                  const block = buffer.slice(0, end);
                  buffer = buffer.slice(end + 2);
                  let name = 'message';
                  let data = '';
                  for (const line of block.split('\n')) {
                     if (line.startsWith('event:')) name = line.slice(6).trim();
                     else if (line.startsWith('data:')) data += line.slice(5).replace(/^ /, '');
                  }
                  if (data) handle(name, JSON.parse(data));
                  if (finished) return;
               }
            }
            if (!finished) throw new Error('A kapcsolat megszakadt, mielőtt a válasz elkészült.');
         };

         run().catch((error: unknown) => {
            if (abort.signal.aborted || finished) return;
            const text =
               error instanceof TypeError
                  ? 'A chat szolgáltatás nem érhető el.'
                  : error instanceof Error
                    ? error.message
                    : String(error);
            observer.error(new Error(text));
         });

         return () => {
            if (!finished) abort.abort();
         };
      });
   }

   /** Forgets a conversation on the server. Unknown IDs (404) are fine: there is nothing left to forget. */
   public forget(conversationId: string): void {
      void fetch(`${CHAT_URL}/${encodeURIComponent(conversationId)}`, { method: 'DELETE' }).catch(
         () => undefined,
      );
   }
}
