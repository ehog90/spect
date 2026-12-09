import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { QueryBuilderGroup, QueryBuilderOperator, QueryBuilderRow } from '@app/types/search.type';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   QUERY_MAX_DEPTH,
   QUERY_TEXT_MAX_LENGTH,
   newCondition,
   newGroup,
} from '@helpers/comment-query.helper';
import { countLines } from '@app/utils/text';
import { UiSegmentedComponent, UiSegmentedOption } from '../../ui/segmented/ui-segmented.component';

/**
 * One group of the compound search: an ÉS / VAGY switch, a NEM toggle and its rows (conditions or nested groups). It
 * never changes its input; every edit is emitted as a new group, so the dialog owns the tree.
 */
@Component({
   selector: 'regor-comment-query-group',
   templateUrl: './comment-query-group.component.html',
   styleUrl: './comment-query-group.component.scss',
   imports: [FaIconComponent, UiSegmentedComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentQueryGroupComponent {
   public readonly group = input.required<QueryBuilderGroup>();
   /** 1 for the root group. */
   public readonly depth = input(1);
   public readonly groupChange = output<QueryBuilderGroup>();
   public readonly remove = output<void>();
   /** Ctrl / Cmd + Enter in a text field. */
   public readonly submit = output<void>();

   public readonly maxTextLength = QUERY_TEXT_MAX_LENGTH;
   public readonly countLines = countLines;
   public readonly isRoot = computed(() => this.depth() === 1);
   public readonly canNest = computed(() => this.depth() < QUERY_MAX_DEPTH);
   public readonly joiner = computed(() => (this.group().op === 'and' ? 'ÉS' : 'VAGY'));
   public readonly opOptions: UiSegmentedOption[] = [
      { id: 'and', label: 'ÉS' },
      { id: 'or', label: 'VAGY' },
   ];

   public setOp(op: string): void {
      this.emit({ op: op as QueryBuilderOperator });
   }

   public toggleNegated(): void {
      this.emit({ negated: !this.group().negated });
   }

   public addCondition(): void {
      this.emit({ rows: [...this.group().rows, newCondition()] });
   }

   public addGroup(): void {
      // The nested group starts with the other operator: that is usually why it is needed.
      this.emit({ rows: [...this.group().rows, newGroup(this.group().op === 'and' ? 'or' : 'and')] });
   }

   public setText(index: number, text: string): void {
      this.updateRow(index, (row) => (row.kind === 'condition' ? { ...row, text } : row));
   }

   public setConditionNegated(index: number, negated: boolean): void {
      this.updateRow(index, (row) => ({ ...row, negated }));
   }

   public replaceRow(index: number, row: QueryBuilderRow): void {
      this.updateRow(index, () => row);
   }

   public removeRow(index: number): void {
      this.emit({ rows: this.group().rows.filter((_, i) => i !== index) });
   }

   private updateRow(index: number, change: (row: QueryBuilderRow) => QueryBuilderRow): void {
      this.emit({ rows: this.group().rows.map((row, i) => (i === index ? change(row) : row)) });
   }

   private emit(change: Partial<QueryBuilderGroup>): void {
      this.groupChange.emit({ ...this.group(), ...change });
   }
}
