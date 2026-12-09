import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormatToNowPipe } from '../../../pipes/format-to-now.pipe';

/** Relative time in the foreground with the exact timestamp quietly next to it. */
@Component({
   selector: 'regor-comment-time',
   template: `
      <fa-icon class="ct-icon" [icon]="['fas', 'clock']" />
      <span class="ct-rel">{{ time() | formatToNow }}</span>
      <span class="ct-abs">{{ time() | date: 'yyyy.MM.dd. HH:mm' }}</span>
   `,
   styleUrls: ['./comment-time.component.scss'],
   imports: [DatePipe, FaIconComponent, FormatToNowPipe],
})
export class CommentTimeComponent {
   public readonly time = input.required<Date>();
}
