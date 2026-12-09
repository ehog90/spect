import {
   ChangeDetectionStrategy,
   Component,
   computed,
   inject,
   input,
   linkedSignal,
   signal,
} from '@angular/core';
import { RegorModalRef } from '@app/overlays/modal-ref';
import type { CommentTextQuery } from '@app/types/comment.type';
import type { QueryBuilderGroup } from '@app/types/search.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   QUERY_MAX_TEXTS,
   QUERY_TEXT_MIN_LENGTH,
   describeQuery,
   groupToQuery,
   queryToGroup,
   validateQueryGroup,
} from '@helpers/comment-query.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { Subject } from 'rxjs';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { CommentQueryGroupComponent } from './comment-query-group.component';

/**
 * "Összetett keresés": builds any `CommentTextQuery` as a tree of groups and conditions, with a live preview. Saving
 * checks the query with the server first, so its `400` reason is shown here instead of an empty result list.
 */
@Component({
   selector: 'regor-comment-query-builder',
   templateUrl: './comment-query-builder.component.html',
   styleUrl: './comment-query-builder.component.scss',
   imports: [FaIconComponent, UiButtonComponent, CommentQueryGroupComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentQueryBuilderComponent {
   private readonly modalRef = inject(RegorModalRef);
   private readonly commentData = inject(CommentDataService);

   public readonly query = input<CommentTextQuery | null>(null);
   public readonly userIds = input<string[]>([]);
   public readonly forumIds = input<string[]>([]);
   /** Emits the built query (`null` when it was saved empty: no text condition); the modal closes after it. */
   public readonly save = new Subject<CommentTextQuery | null>();

   public readonly minLength = QUERY_TEXT_MIN_LENGTH;
   public readonly maxTexts = QUERY_MAX_TEXTS;
   public readonly root = linkedSignal<QueryBuilderGroup>(() => queryToGroup(this.query()));
   public readonly built = computed(() => groupToQuery(this.root()));
   public readonly preview = computed(() => describeQuery(this.built()));
   public readonly errors = computed(() =>
      validateQueryGroup(this.root(), this.userIds().length > 0 || this.forumIds().length > 0),
   );
   /** Errors are shown once the user tried to save, or for rows already typed into. */
   public readonly attempted = signal(false);
   public readonly checking = signal(false);
   public readonly serverError = signal<string | null>(null);

   public setRoot(group: QueryBuilderGroup): void {
      this.root.set(group);
      this.serverError.set(null);
   }

   public cancel(): void {
      this.modalRef.hide();
   }

   public async submit(): Promise<void> {
      this.attempted.set(true);
      if (this.errors().length > 0 || this.checking()) return;
      const query = this.built();
      if (!query) {
         // Nothing for the server to reject: the search runs with the user and forum filters only.
         this.save.next(null);
         this.modalRef.hide();
         return;
      }
      this.checking.set(true);
      const reason = await this.commentData.searchCommentsV2FailureReason({
         q: query,
         t: [],
         op: 'AND',
         u: this.userIds(),
         f: this.forumIds(),
         l: 1,
         o: 0,
      });
      this.checking.set(false);
      if (reason) {
         this.serverError.set(reason);
         return;
      }
      this.save.next(query);
      this.modalRef.hide();
   }
}
