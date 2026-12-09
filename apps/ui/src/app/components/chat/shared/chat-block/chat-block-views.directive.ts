import { Directive, TemplateRef, inject } from '@angular/core';

/** The full view of a source block, inside `regor-chat-block`: `<ng-template chatBlockFull>`. */
@Directive({ selector: 'ng-template[chatBlockFull]' })
export class ChatBlockFullDirective {
   public readonly template = inject(TemplateRef);
}

/**
 * The condensed view of a source block, inside `regor-chat-block`: `<ng-template chatBlockCompact>`. A block that
 * declares one gets the view switch in its header.
 */
@Directive({ selector: 'ng-template[chatBlockCompact]' })
export class ChatBlockCompactDirective {
   public readonly template = inject(TemplateRef);
}
