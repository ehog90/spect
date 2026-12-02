import { Pipe, PipeTransform } from '@angular/core';
import { renderMarkdown } from '@helpers/chat.helper';

/** Markdown of a chat answer as HTML; bind it with `[innerHTML]`, so Angular's sanitizer runs on it too. */
@Pipe({
   name: 'chatMarkdown',
})
export class ChatMarkdownPipe implements PipeTransform {
   public transform(value: string | null | undefined): string {
      return value ? renderMarkdown(value) : '';
   }
}
