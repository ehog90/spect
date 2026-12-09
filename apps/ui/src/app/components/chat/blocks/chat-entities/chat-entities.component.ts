import { NgComponentOutlet } from '@angular/common';
import {
   ChangeDetectionStrategy,
   Component,
   OnInit,
   type Signal,
   computed,
   inject,
   input,
   linkedSignal,
   output,
   signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type {
   ChatAssistantMessage,
   ChatBlockContext,
   ChatSourceBlock,
   ChatSourceSection,
} from '@app/types/chat.type';
import type { User } from '@app/types/user.type';
import { ProfilePictureDirective } from '@app/directives/profile-picture.directive';
import { FormatToNowPipe } from '@app/pipes/format-to-now.pipe';
import { ModalWindowService } from '@services/modal-window.service';
import { CompactCommentComponent } from '../../../common/compact-comment/compact-comment.component';
import { ForumGlyphComponent } from '../../../forum-glyph/forum-glyph.component';
import { UserBadgeComponent } from '../../../user-badge/user-badge.component';
import { ChatCollapseDirective } from '../../shared/chat-collapse.directive';
import { CHAT_SOURCE_BLOCKS } from '../chat-source-blocks';

/** Comments listed before "még N". */
const COMMENTS_PREVIEW = 3;
/** The API sends a default date (year 1) when it only knows a thread through a comment. */
const KNOWN_DATE_FROM = Date.UTC(2000, 0, 1);
/** Prefix of the key of a block switched to the full view; blocks start condensed. */
const FULL_PREFIX = 'full:';

/** Makes the ids of the collapsible bodies unique across answers. */
let nextInstance = 0;

/**
 * The sources of an answer under "Források": its source blocks (votes, searches, word clouds, …; see
 * `CHAT_SOURCE_BLOCKS`), each drawn by its own component in the shared block frame, then the plain lists of users,
 * threads and comments the answer is about.
 *
 * It owns the blocks' view state and hands each block a context: folded or open, condensed or full, refreshed, and
 * — for an answer restored from storage or history — whether it was loaded by hand. Folds and condensed views are
 * saved with the message; manual loads are not, so a reopened conversation never fetches by itself.
 */
@Component({
   selector: 'regor-chat-entities',
   templateUrl: './chat-entities.component.html',
   styleUrls: ['./chat-entities.component.scss'],
   imports: [
      NgComponentOutlet,
      RouterLink,
      FaIconComponent,
      ProfilePictureDirective,
      FormatToNowPipe,
      ForumGlyphComponent,
      CompactCommentComponent,
      UserBadgeComponent,
      ChatCollapseDirective,
   ],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatEntitiesComponent implements OnInit {
   private readonly modal = inject(ModalWindowService);

   public readonly message = input.required<ChatAssistantMessage>();
   /** The view state changed; the owner stores it. */
   public readonly closedChange = output<string[]>();

   private readonly instance = nextInstance++;

   // #region Blocks

   /** The answer's source blocks, consecutive ones of the same grid together. */
   public readonly sections = computed((): ChatSourceSection[] => {
      const message = this.message();
      const sections: ChatSourceSection[] = [];
      for (const spec of CHAT_SOURCE_BLOCKS) {
         const blocks = (message[spec.field] ?? []) as unknown[];
         blocks.forEach((block, index) => {
            const key = `${spec.key}-${index}`;
            if (spec.selfContained) this.selfContained.add(key);
            const item: ChatSourceBlock = {
               key,
               component: spec.component,
               inputs: { ...spec.inputs, block, ctx: this.context(key) },
            };
            const last = sections.at(-1);
            if (spec.grid && last?.grid && last.id.startsWith(`${spec.grid}:`)) last.blocks.push(item);
            else sections.push({ id: `${spec.grid ?? 'list'}:${key}`, grid: !!spec.grid, blocks: [item] });
         });
      }
      return sections;
   });

   /** Keys of the blocks that never wait for a manual load (`selfContained` in their spec). */
   private readonly selfContained = new Set<string>();

   private readonly blockKeys = computed(() => this.sections().flatMap((s) => s.blocks.map((b) => b.key)));

   /** Every source under the title, shown next to it so a folded list still says how much it holds. */
   public readonly sourceCount = computed(() => {
      const m = this.message();
      return (
         this.blockKeys().length +
         m.users.length +
         m.threads.length +
         m.comments.length +
         m.cadreSheets.length
      );
   });

   // #endregion Blocks

   // #region View state

   /** Folded block keys (`all` is the whole list) and `full:{key}` for blocks switched to the full view, as saved. */
   private readonly closed = linkedSignal<ReadonlySet<string>>(() => new Set(this.message().collapsed ?? []));
   /** Blocks that were opened at some point: their content has loaded and stays, also when folded again. */
   private readonly loaded = signal<ReadonlySet<string>>(new Set());
   /** The list was open at some point; until then nothing inside it loads. */
   private readonly sectionSeen = signal(false);
   /** Blocks of a restored answer that were loaded by hand. */
   private readonly awake = signal<ReadonlySet<string>>(new Set());
   /** How often a block was refreshed, by its key. */
   private readonly refreshes = signal<Readonly<Record<string, number>>>({});
   private readonly restored = computed(() => !!this.message().restored);
   private readonly contexts = new Map<string, ChatBlockContext>();

   public readonly sectionOpen = computed(() => !this.closed().has('all'));

   /** Blocks of a restored answer still waiting for a manual load. */
   public readonly dormantCount = computed(() =>
      this.restored()
         ? this.blockKeys().filter((key) => !this.selfContained.has(key) && !this.awake().has(key)).length
         : 0,
   );

   public ngOnInit(): void {
      if (this.sectionOpen()) this.sectionSeen.set(true);
   }

   public toggleAll(): void {
      const open = !this.sectionOpen();
      if (open) this.sectionSeen.set(true);
      this.setFlag('all', !open);
   }

   /** Loads every waiting block of a restored answer. */
   public wakeAll(): void {
      this.awake.set(new Set(this.blockKeys()));
   }

   /** For `aria-controls`: the toggle names the body it folds. */
   public bodyId(key: string): string {
      return `src-${this.instance}-${key}`;
   }

   /** The view state of one block; the same object for the block's whole life. */
   private context(key: string): ChatBlockContext {
      let context = this.contexts.get(key);
      if (context) return context;
      const open: Signal<boolean> = computed(() => !this.closed().has(key));
      context = {
         key,
         bodyId: this.bodyId(key),
         open,
         setOpen: (value) => {
            if (value === open()) return;
            this.loaded.update((keys) => new Set(keys).add(key));
            this.setFlag(key, !value);
         },
         // Condensed unless switched to the full view; a block without a condensed view is always full.
         compact: computed(() => !this.closed().has(FULL_PREFIX + key)),
         setCompact: (value) => this.setFlag(FULL_PREFIX + key, !value),
         active: computed(() => this.loaded().has(key) || (this.sectionSeen() && open())),
         dormant: computed(() => this.restored() && !this.selfContained.has(key) && !this.awake().has(key)),
         wake: () => this.awake.update((keys) => new Set(keys).add(key)),
         refreshTick: computed(() => this.refreshes()[key] ?? 0),
         refresh: () => this.refreshes.update((ticks) => ({ ...ticks, [key]: (ticks[key] ?? 0) + 1 })),
         users: computed(() => this.message().users),
         comments: computed(() => this.message().comments),
         mapCommentIds: computed(() => this.message().mapComments?.[0]?.commentIds ?? []),
         openUser: (userId) => void this.openCadreSheet(userId),
      };
      this.contexts.set(key, context);
      return context;
   }

   /** Sets or clears one key of the saved view state and hands the whole state to the owner. */
   private setFlag(key: string, on: boolean): void {
      if (this.closed().has(key) === on) return;
      this.closed.update((keys) => {
         const next = new Set(keys);
         if (on) next.add(key);
         else next.delete(key);
         return next;
      });
      this.closedChange.emit([...this.closed()]);
   }

   // #endregion View state

   // #region Lists

   public readonly showAllComments = signal(false);

   public readonly visibleComments = computed(() => {
      const comments = this.message().comments;
      return this.showAllComments() ? comments : comments.slice(0, COMMENTS_PREVIEW);
   });
   public readonly hiddenComments = computed(
      () => this.message().comments.length - this.visibleComments().length,
   );

   public userName(user: User): string {
      return user.customName || user.lastKnownNames?.displayName || user.userId;
   }

   /** Null for the placeholder dates of threads that were only seen through a comment. */
   public knownDate(value: Date | string | null | undefined): Date | null {
      if (!value) return null;
      const date = new Date(value);
      return date.getTime() > KNOWN_DATE_FROM ? date : null;
   }

   // #endregion Lists

   /** The cadre sheet in the side panel, as from a comment's menu. */
   public async openCadreSheet(userId: string): Promise<void> {
      const { CadreSheetComponent } =
         await import('@components/cadre-sheets/cadre-sheet/cadre-sheet.component');
      this.modal.showModalWindow(
         CadreSheetComponent,
         { displayedInDialog: true, userId },
         'side',
         'Káderlap',
      );
   }
}
