import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
   ChatCommand,
   ChatConversation,
   ChatConversationSummary,
   ChatEvent,
   ChatPrompt,
   ChatResponse,
   ChatToolStatus,
   ForumMention,
   UserMention,
} from '@app/types/chat.type';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';

const CHAT_URL = '/api/chat';

/**
 * Client of the `spect-chat` service. The answer streams as Server-Sent Events over a `POST`, which `EventSource`
 * cannot send, so the stream is read with `fetch`.
 */
@Injectable({
   providedIn: 'root',
})
export class ChatDataService {
   private readonly http = inject(HttpClient);
   /** The slash commands, loaded once per session; dropped after an error so the next `/` tries again. */
   private prompts$: Observable<ChatPrompt[]> | null = null;

   /**
    * Sends one message and streams the answer. The observable completes after `done` and errors with a message that
    * can be shown to the user. Unsubscribing cancels the answer; the server then keeps nothing from the turn. With a
    * `command` (a slash command), the server runs the MCP prompt instead of handing the text to Claude as is.
    */
   public send(
      message: string,
      conversationId: string | null,
      command?: ChatCommand | null,
      editTurnIndex?: number | null,
   ): Observable<ChatEvent> {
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
                     status: payload['status'] as ChatToolStatus,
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
               body: JSON.stringify({
                  message,
                  conversationId,
                  ...(command ? { command } : {}),
                  // Editing a sent message: that turn and the later ones are replaced once the new answer is done.
                  ...(editTurnIndex != null && conversationId ? { editTurnIndex } : {}),
               }),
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

   /** The slash commands for the `/` menu (the MCP server's prompts); cached for the session. */
   public prompts(): Observable<ChatPrompt[]> {
      this.prompts$ ??= this.http.get<ChatPrompt[]>(`${CHAT_URL}/prompts`).pipe(
         catchError((error: unknown) => {
            this.prompts$ = null;
            return throwError(() => error);
         }),
         shareReplay(1),
      );
      return this.prompts$;
   }

   /** Users matching a typed name, for the `@` menu; finds custom and other names too. Errors with 502 when down. */
   public mentionUsers(query: string, limit = 10): Observable<UserMention[]> {
      const params = new HttpParams().set('q', query).set('limit', limit);
      return this.http.get<UserMention[]>(`${CHAT_URL}/mentions/users`, { params });
   }

   /**
    * Active forums matching a typed name, for the `@` menu; ignores case and accents. An empty query returns all
    * active forums, sorted by name. Errors with 502 when the MCP server is down.
    */
   public mentionForums(query = '', limit = 50): Observable<ForumMention[]> {
      const params = new HttpParams().set('q', query).set('limit', limit);
      return this.http.get<ForumMention[]>(`${CHAT_URL}/mentions/forums`, { params });
   }

   /** Stored conversations, most recently used first; `before` is the `lastUsedAt` of the last one shown. */
   public conversations(limit: number, before: string | null = null): Observable<ChatConversationSummary[]> {
      let params = new HttpParams().set('limit', limit);
      if (before) params = params.set('before', before);
      return this.http.get<ChatConversationSummary[]>(`${CHAT_URL}/conversations`, { params });
   }

   /** One stored conversation with its turns; errors with status 404 when it is gone. */
   public conversation(conversationId: string): Observable<ChatConversation> {
      return this.http.get<ChatConversation>(
         `${CHAT_URL}/conversations/${encodeURIComponent(conversationId)}`,
      );
   }

   /** Deletes a stored conversation with all its turns. */
   public deleteConversation(conversationId: string): Observable<void> {
      return this.http.delete<void>(`${CHAT_URL}/conversations/${encodeURIComponent(conversationId)}`);
   }
}
