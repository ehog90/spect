import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   Injector,
   afterNextRender,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { ChatConversationSummary } from '@app/types/chat.type';
import { groupConversations } from '@helpers/chat.helper';
import { ChatDataService } from '@services/data/chat-data.service';
import type { Subscription } from 'rxjs';

const PAGE_SIZE = 30;
/** A downward drag of the sheet's handle longer than this (px) closes it on phones. */
const CLOSE_DRAG = 90;

const timeFormat = new Intl.DateTimeFormat('hu-HU', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric' });
const yearFormat = new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'short', day: 'numeric' });

/**
 * The stored conversations, in a modal `<dialog>`: a bottom sheet on phones and a drawer from the left on wider
 * screens. Picking one asks the page to load it; deleting asks once more inline. `docked` shows the same list in place
 * instead, always open, as the sidebar of the full-screen chat.
 */
@Component({
   selector: 'regor-chat-history',
   templateUrl: './chat-history.component.html',
   styleUrls: ['./chat-history.component.scss'],
   imports: [FaIconComponent, NgTemplateOutlet],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatHistoryComponent {
   private readonly chat = inject(ChatDataService);
   private readonly injector = inject(Injector);
   private readonly destroyRef = inject(DestroyRef);

   /** The conversation on screen, highlighted in the list. */
   public readonly activeId = input<string | null>(null);
   /** Disables picking while an answer streams. */
   public readonly busy = input(false);
   /** Shown in place and always open (a sidebar), not as a dialog. */
   public readonly docked = input(false);
   /**
    * Changes whenever the conversation on screen gets a new ID or title; the docked list then fetches its newest page
    * again, so a new conversation shows up at the top without a reload.
    */
   public readonly revision = input<string | null>(null);

   public readonly picked = output<ChatConversationSummary>();
   public readonly deleted = output<string>();
   public readonly newChat = output<void>();

   private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
   private readonly sentinel = viewChild<ElementRef<HTMLElement>>('sentinel');
   private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

   public readonly items = signal<ChatConversationSummary[]>([]);
   public readonly loading = signal(false);
   public readonly error = signal<string | null>(null);
   public readonly complete = signal(false);
   public readonly filter = signal('');
   /** The item asking "really delete?". */
   public readonly confirmId = signal<string | null>(null);
   public readonly deletingId = signal<string | null>(null);
   /** Vertical drag offset of the sheet (px), while its handle is dragged. */
   public readonly drag = signal(0);
   public readonly opened = signal(false);

   public readonly groups = computed(() => {
      const query = normalize(this.filter().trim());
      const items = query
         ? this.items().filter((c) => normalize(c.summary ?? '').includes(query))
         : this.items();
      return groupConversations(items);
   });
   public readonly filtering = computed(() => this.filter().trim().length > 0);
   public readonly skeletons = [0, 1, 2, 3, 4, 5];

   private page: Subscription | null = null;
   private observer: IntersectionObserver | null = null;
   private dragStart: number | null = null;

   private refreshSub: Subscription | null = null;
   private lastRevision: string | null | undefined = undefined;

   constructor() {
      this.destroyRef.onDestroy(() => {
         this.page?.unsubscribe();
         this.refreshSub?.unsubscribe();
         this.observer?.disconnect();
      });

      // Docked: loaded right away, and the newest page refreshed as the conversation on screen changes.
      effect(() => {
         if (!this.docked()) return;
         const revision = this.revision();
         // Only `docked` and `revision` are dependencies, not the list state the loading reads and writes.
         untracked(() => {
            if (this.lastRevision === undefined) {
               this.lastRevision = revision;
               this.opened.set(true);
               this.reload();
               afterNextRender(() => this.watchSentinel(), { injector: this.injector });
               return;
            }
            if (revision === this.lastRevision) return;
            this.lastRevision = revision;
            this.refreshTop();
         });
      });
   }

   // #region Open / close

   public open(): void {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
         this.search()?.nativeElement.focus();
         return;
      }
      if (dialog.open) return;
      this.confirmId.set(null);
      this.drag.set(0);
      dialog.showModal();
      this.opened.set(true);
      // Always fresh: another tab or device may have changed the list.
      this.reload();
      afterNextRender(
         () => {
            this.watchSentinel();
            // A phone would pop its keyboard over the list; only wide screens get the search focused.
            if (!matchMedia('(pointer: coarse)').matches) this.search()?.nativeElement.focus();
         },
         { injector: this.injector },
      );
   }

   public close(): void {
      const dialog = this.dialog()?.nativeElement;
      if (dialog?.open) dialog.close();
   }

   /** The native `close` (Esc, `close()`) ends here. */
   public onClosed(): void {
      this.opened.set(false);
      this.observer?.disconnect();
      this.observer = null;
      this.filter.set('');
   }

   /** A click on the backdrop lands on the dialog itself, outside its panel. */
   public onDialogClick(event: MouseEvent): void {
      if (event.target === this.dialog()?.nativeElement) this.close();
   }

   // #endregion Open / close

   // #region Actions

   public pick(item: ChatConversationSummary): void {
      if (this.busy() || this.confirmId() === item.id) return;
      this.picked.emit(item);
      this.close();
   }

   public startNew(): void {
      this.newChat.emit();
      this.close();
   }

   public askDelete(event: Event, id: string): void {
      event.stopPropagation();
      this.confirmId.set(id);
   }

   public cancelDelete(event: Event): void {
      event.stopPropagation();
      this.confirmId.set(null);
   }

   public confirmDelete(event: Event, id: string): void {
      event.stopPropagation();
      this.deletingId.set(id);
      this.chat.deleteConversation(id).subscribe({
         next: () => this.removed(id),
         error: (error: { status?: number }) => {
            // Already gone elsewhere: just as good.
            if (error?.status === 404) {
               this.removed(id);
               return;
            }
            this.deletingId.set(null);
            this.confirmId.set(null);
            this.error.set('Nem sikerült törölni a beszélgetést.');
         },
      });
   }

   private removed(id: string): void {
      this.items.update((list) => list.filter((c) => c.id !== id));
      this.deletingId.set(null);
      this.confirmId.set(null);
      this.deleted.emit(id);
   }

   public onFilter(event: Event): void {
      this.filter.set((event.target as HTMLInputElement).value);
   }

   public clearFilter(): void {
      this.filter.set('');
      this.search()?.nativeElement.focus();
   }

   public reload(): void {
      this.page?.unsubscribe();
      this.page = null;
      this.items.set([]);
      this.complete.set(false);
      this.error.set(null);
      this.loadMore();
   }

   /** The newest page again, merged over the list: new and renamed conversations move to the top in place. */
   private refreshTop(): void {
      if (this.page) return;
      this.refreshSub?.unsubscribe();
      this.refreshSub = this.chat.conversations(PAGE_SIZE, null).subscribe({
         next: (fresh) => {
            const ids = new Set(fresh.map((c) => c.id));
            this.items.update((current) =>
               [...fresh, ...current.filter((c) => !ids.has(c.id))].sort((a, b) =>
                  a.lastUsedAt < b.lastUsedAt ? 1 : a.lastUsedAt > b.lastUsedAt ? -1 : 0,
               ),
            );
         },
         // The list on screen is still good; the next change tries again.
         error: () => undefined,
         complete: () => (this.refreshSub = null),
      });
   }

   public loadMore(): void {
      if (this.page || this.complete()) return;
      const before = this.items().at(-1)?.lastUsedAt ?? null;
      this.loading.set(true);
      this.error.set(null);
      this.page = this.chat.conversations(PAGE_SIZE, before).subscribe({
         next: (list) => {
            this.items.update((current) => {
               const seen = new Set(current.map((c) => c.id));
               return [...current, ...list.filter((c) => !seen.has(c.id))];
            });
            if (list.length < PAGE_SIZE) this.complete.set(true);
         },
         error: () => {
            this.loading.set(false);
            this.page = null;
            this.error.set('Nem sikerült betölteni a beszélgetéseket.');
         },
         complete: () => {
            this.loading.set(false);
            this.page = null;
            // A short first page may not fill the panel; the sentinel is then still visible, without a new event.
            afterNextRender(() => this.loadIfSentinelVisible(), { injector: this.injector });
         },
      });
   }

   // #endregion Actions

   // #region Sheet drag (phones)

   public onHandleDown(event: PointerEvent): void {
      if (event.pointerType === 'mouse') return;
      this.dragStart = event.clientY;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
   }

   public onHandleMove(event: PointerEvent): void {
      if (this.dragStart === null) return;
      this.drag.set(Math.max(0, event.clientY - this.dragStart));
   }

   public onHandleUp(): void {
      if (this.dragStart === null) return;
      this.dragStart = null;
      if (this.drag() > CLOSE_DRAG) this.close();
      this.drag.set(0);
   }

   // #endregion Sheet drag (phones)

   // #region View helpers

   public when(item: ChatConversationSummary): string {
      const at = new Date(item.lastUsedAt);
      const now = new Date();
      if (at.toDateString() === now.toDateString()) return timeFormat.format(at);
      return at.getFullYear() === now.getFullYear() ? dayFormat.format(at) : yearFormat.format(at);
   }

   public title(item: ChatConversationSummary): string {
      return item.summary?.trim() || 'Névtelen beszélgetés';
   }

   // #endregion View helpers

   private watchSentinel(): void {
      const el = this.sentinel()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      this.observer?.disconnect();
      this.observer = new IntersectionObserver(
         (entries) => {
            if (entries.some((e) => e.isIntersecting) && !this.filtering()) this.loadMore();
         },
         { root: el.closest('.history-list'), rootMargin: '200px 0px' },
      );
      this.observer.observe(el);
   }

   private loadIfSentinelVisible(): void {
      const el = this.sentinel()?.nativeElement;
      const root = el?.closest('.history-list');
      if (!el || !root || this.complete() || this.filtering()) return;
      if (el.getBoundingClientRect().top < root.getBoundingClientRect().bottom + 200) this.loadMore();
   }
}

/** Case- and accent-insensitive, so "kovacs" finds "Kovács". */
function normalize(text: string): string {
   return text.toLocaleLowerCase('hu-HU').normalize('NFD').replace(/[̀-ͯ]/g, '');
}
