import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { buildForumRelationGraph, VoteRelationGraph, DEFAULT_MAX_EDGES } from '../interaction-relations';
import { ForumInteractionMesh3dComponent } from '../forum-interaction-mesh-3d/forum-interaction-mesh-3d.component';

type NameLookup = Record<string, { name: string; userName: string }>;

const EMPTY_GRAPH: VoteRelationGraph = { edges: [], nodeIds: [], weightById: {} };

/**
 * Self-contained, reusable 3D relations graph of one forum: loads `GET /api/votes/forum-relations` for the given
 * forum and window, resolves the user names, and draws the mesh with only the search box left of the controls.
 */
@Component({
   selector: 'regor-forum-relations-3d',
   template: `
      <regor-forum-interaction-mesh-3d
         [minimal]="true"
         [graph]="graph()"
         [nameLookup]="nameLookup()"
         [loading]="monitor().isActive"
         [connectionLimit]="connectionLimit()"
      />
   `,
   styles: `
      :host {
         display: block;
         min-width: 0;
      }
   `,
   imports: [ForumInteractionMesh3dComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForumRelations3dComponent {
   private readonly voteService = inject(VoteService);
   private readonly userDataService = inject(UserDataService);
   private readonly destroyRef = inject(DestroyRef);

   public readonly forumId = input.required<string>();
   public readonly daysBack = input(7);
   public readonly connectionLimit = input(DEFAULT_MAX_EDGES);

   protected readonly graph = signal<VoteRelationGraph>(EMPTY_GRAPH);
   protected readonly nameLookup = signal<NameLookup>({});
   protected readonly monitor = createMonitorSignal();

   private subscription?: Subscription;

   public constructor() {
      effect(() => {
         const forumId = this.forumId();
         const days = this.daysBack();
         untracked(() => this.load(forumId, days));
      });
      this.destroyRef.onDestroy(() => this.subscription?.unsubscribe());
   }

   private load(forumId: string, days: number): void {
      this.subscription?.unsubscribe();
      this.graph.set(EMPTY_GRAPH);
      this.nameLookup.set({});
      this.subscription = this.voteService
         .getForumVoteRelations(forumId, days)
         .pipe(monitorSignal(this.monitor), takeUntilDestroyed(this.destroyRef))
         .subscribe((relations) => {
            const graph = buildForumRelationGraph(relations);
            this.graph.set(graph);
            this.resolveNames(graph.nodeIds);
         });
   }

   private resolveNames(ids: string[]): void {
      const unique = Array.from(new Set(ids));
      if (unique.length === 0) {
         return;
      }
      this.userDataService
         .getBulkUserInfo(unique)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((users) => {
            const lookup: NameLookup = {};
            for (const user of users ?? []) {
               lookup[user.userId] = {
                  name:
                     user.customName ||
                     user.lastKnownNames?.displayName ||
                     user.lastKnownNames?.userName ||
                     user.userId,
                  userName: user.lastKnownNames?.userName ?? '',
               };
            }
            this.nameLookup.set(lookup);
         });
   }
}
