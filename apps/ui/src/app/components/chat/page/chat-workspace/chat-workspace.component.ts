import { CdkScrollable } from '@angular/cdk/scrolling';
import {
   ChangeDetectionStrategy,
   Component,
   afterNextRender,
   computed,
   DestroyRef,
   inject,
   signal,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { LiveDataService } from '@services/live-data.service';
import { ShellReturnService } from '@services/shell-return.service';
import { ThemeService } from '@services/theme.service';
import { fromEvent, skip } from 'rxjs';
import { ChatHistoryComponent } from '../chat-history/chat-history.component';
import { ChatPageComponent } from '../chat-page/chat-page.component';
import { SpectLogoComponent } from '@components/spect-logo/spect-logo.component';

/** From this width the conversations stay docked beside the chat; below it they open as a sheet. */
const WIDE_QUERY = '(min-width: 1024px)';
const COLLAPSED_KEY = 'spect-chat-side-collapsed';

/**
 * Hector as a full-screen app of its own, outside the Spect shell: the conversations in a sidebar, the chat in a
 * reading column with its own header. It stays one app with Spect: the same services and storage (the conversation
 * survives a trip to a cadre sheet and back), the shell's scroll container contract (`#content`, so everything that
 * scrolls or observes through `AppScrollService` works unchanged), and links both ways: the blocks' links open the
 * shell's pages, and "Vissza" leads back to the page the user came from.
 */
@Component({
   selector: 'regor-chat-workspace',
   templateUrl: './chat-workspace.component.html',
   styleUrls: ['./chat-workspace.component.scss'],
   imports: [CdkScrollable, ChatHistoryComponent, ChatPageComponent, FaIconComponent, SpectLogoComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatWorkspaceComponent {
   private readonly router = inject(Router);
   private readonly route = inject(ActivatedRoute);
   private readonly destroyRef = inject(DestroyRef);

   public readonly themeService = inject(ThemeService);
   public readonly connected = inject(LiveDataService).connected;
   public readonly returnUrl = inject(ShellReturnService).url;

   /** The chat; only there once the view is created, so everything reading it allows for its absence. */
   private readonly page = viewChild(ChatPageComponent);

   public readonly wide = signal(matchMedia(WIDE_QUERY).matches);
   /** The docked sidebar folded away on a wide screen; remembered in this browser. */
   public readonly collapsed = signal(readCollapsed());
   public readonly sideShown = computed(() => this.wide() && !this.collapsed());

   /** A new ID or title of the conversation on screen refreshes the docked list. */
   public readonly revision = computed(() => {
      const page = this.page();
      return page ? `${page.conversationId() ?? ''}\n${page.summary() ?? ''}` : null;
   });

   public readonly title = computed(() => {
      const page = this.page();
      if (page?.opening()) return 'Megnyitás…';
      if (!page || page.empty()) return 'Új beszélgetés';
      return page.summary() ?? 'Új beszélgetés';
   });

   constructor() {
      const wide = matchMedia(WIDE_QUERY);
      fromEvent<MediaQueryListEvent>(wide, 'change')
         .pipe(takeUntilDestroyed())
         .subscribe((event) => this.wide.set(event.matches));

      // `/chat?new=1&q=…`: another page of Spect starts a fresh conversation, optionally with a question that waits
      // in the field to be sent. Also while Hector is already open, so it follows the query params, not just the first.
      afterNextRender(() => {
         this.handleHandover();
         this.route.queryParamMap.pipe(skip(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.handleHandover());
      });
   }

   private handleHandover(): void {
      const params = this.route.snapshot.queryParamMap;
      const question = params.get('q');
      const fresh = params.has('new');
      if (!question && !fresh) return;
      const page = this.page();
      if (fresh) page?.newChat();
      if (question) page?.prefill(question);
      void this.router.navigate([], {
         relativeTo: this.route,
         queryParams: { q: null, new: null },
         replaceUrl: true,
      });
   }

   /** The conversations: the docked sidebar on wide screens (folded out again if needed), the sheet otherwise. */
   public showConversations(): void {
      if (this.wide()) {
         this.setCollapsed(false);
      } else {
         this.page()?.openHistory();
      }
   }

   public toggleSide(): void {
      this.setCollapsed(!this.collapsed());
   }

   /** Back into Spect, to the page the user came from (search, cadre sheet, …). */
   public back(event: MouseEvent): void {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      void this.router.navigateByUrl(this.returnUrl());
   }

   public switchTheme(): void {
      this.themeService.switchStyle(this.themeService.firstActiveStyle.name === 'dark-style' ? 'light-style' : 'dark-style');
   }

   public get dark(): boolean {
      return this.themeService.firstActiveStyle.name === 'dark-style';
   }

   private setCollapsed(collapsed: boolean): void {
      this.collapsed.set(collapsed);
      try {
         localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
      } catch {
         // Storage blocked: the choice lasts for this visit only.
      }
   }
}

function readCollapsed(): boolean {
   try {
      return localStorage.getItem(COLLAPSED_KEY) === '1';
   } catch {
      return false;
   }
}
