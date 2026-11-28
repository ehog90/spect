import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { CommentTextQuery } from '@app/types/comment.type';
import type { QueryBuilderRow } from '@app/types/search.type';
import { flattenText, toRow } from '@helpers/comment-query.helper';

/** A group of one row reads as that row; a negated one keeps its frame so the NEM stays on it. */
function collapse(row: QueryBuilderRow): QueryBuilderRow {
   if (row.kind === 'group' && row.rows.length === 1 && !row.negated) return collapse(row.rows[0]);
   return row;
}

/**
 * A text query, read-only, as the chips of the chat: quoted texts, excluded ones in red with "nem", the operators as
 * small pills between them, and nested groups in a light frame instead of parentheses. Multi-line texts are shown on
 * one line.
 */
@Component({
   selector: 'regor-comment-query-view',
   templateUrl: './comment-query-view.component.html',
   styleUrl: './comment-query-view.component.scss',
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentQueryViewComponent {
   public readonly query = input<CommentTextQuery | null>(null);
   /** Set by the view itself for nested rows. */
   public readonly row = input<QueryBuilderRow | null>(null);
   public readonly nested = input(false);

   public readonly node = computed(() => {
      const row = this.row();
      if (row) return collapse(row);
      const query = this.query();
      return query ? collapse(toRow(query)) : null;
   });
   public readonly flatten = flattenText;
}
