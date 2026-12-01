import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import type { CommandParamOption, CommandParamSpec, CommandParamsSpec } from '@app/types/chat.type';
import { EssentialDataService } from '@services/data/essential-data.service';

/**
 * The parameter bar above the composer for a command with one (`/last_active_threads`, `/last_active_users`): one row
 * of pill buttons per parameter, the picked one filled. On phones a row scrolls sideways instead of wrapping. The
 * buttons cancel their mousedown, so the field keeps focus and the keyboard stays up.
 */
@Component({
   selector: 'regor-chat-command-params',
   template: `
      @for (row of rows(); track row.param.name) {
         <div class="ccp-row" role="radiogroup" [attr.aria-label]="row.param.label">
            <span class="ccp-label"><fa-icon [icon]="['fas', row.param.icon]" />{{ row.param.label }}</span>
            <div class="ccp-options">
               @for (option of row.options; track option.value) {
                  @let picked = (values()[row.param.name] ?? row.param.initial) === option.value;
                  <button
                     type="button"
                     class="ccp-option"
                     role="radio"
                     [class.ccp-picked]="picked"
                     [attr.aria-checked]="picked"
                     (mousedown)="$event.preventDefault()"
                     (click)="pick(row.param.name, option.value)"
                  >
                     {{ option.label }}
                  </button>
               }
            </div>
         </div>
      }
   `,
   styles: `
      :host {
         display: flex;
         flex-direction: column;
         gap: 0.4rem;
         min-width: 0;
         padding: 0.55rem 0.6rem;
         border-radius: 1.1rem;
         border: 1px solid var(--hairline, rgba(var(--bs-primary-rgb), 0.16));
         background:
            radial-gradient(120% 120% at 0% 0%, rgba(var(--bs-primary-rgb), 0.08), transparent 60%),
            var(--raised, var(--bs-body-bg));
         color: var(--bs-primary);
         box-shadow: 0 0.8rem 1.6rem -1.4rem rgba(0, 0, 0, 0.7);
         animation: ccp-in 0.18s ease-out;

         @media (prefers-reduced-motion: reduce) {
            animation: none;
         }
      }

      .ccp-row {
         display: flex;
         align-items: center;
         gap: 0.6rem;
         min-width: 0;
      }

      .ccp-label {
         display: inline-flex;
         flex: 0 0 5.5rem;
         align-items: center;
         gap: 0.35rem;
         font-size: 0.64rem;
         font-weight: 800;
         text-transform: uppercase;
         letter-spacing: 0.07em;
         opacity: 0.6;

         fa-icon {
            font-size: 0.7rem;
         }
      }

      /* Sideways scrolling, without a scrollbar and with the edges faded. */
      .ccp-options {
         display: flex;
         flex: 1 1 auto;
         gap: 0.3rem;
         min-width: 0;
         margin: -0.2rem;
         padding: 0.2rem;
         overflow-x: auto;
         overscroll-behavior-x: contain;
         scrollbar-width: none;
         -webkit-overflow-scrolling: touch;

         &::-webkit-scrollbar {
            display: none;
         }
      }

      .ccp-option {
         flex: 0 0 auto;
         height: 1.8rem;
         padding: 0 0.75rem;
         border: 1px solid rgba(var(--bs-primary-rgb), 0.18);
         border-radius: 999px;
         background: rgba(var(--bs-primary-rgb), 0.05);
         color: inherit;
         font: inherit;
         font-size: 0.75rem;
         font-weight: 700;
         white-space: nowrap;
         font-variant-numeric: tabular-nums;
         cursor: pointer;
         transition:
            background 0.15s ease,
            border-color 0.15s ease,
            color 0.15s ease;

         &:hover:not(.ccp-picked) {
            border-color: rgba(var(--bs-primary-rgb), 0.35);
            background: rgba(var(--bs-primary-rgb), 0.1);
         }

         &:focus-visible {
            outline: 2px solid var(--bs-primary);
            outline-offset: 1px;
         }

         &.ccp-picked {
            border-color: var(--bs-primary);
            background: var(--bs-primary);
            color: var(--bs-body-bg);
         }

         @media (pointer: coarse) {
            height: 2.25rem;
            padding: 0 0.9rem;
         }

         @media (prefers-reduced-motion: reduce) {
            transition: none;
         }
      }

      /* Phones: the label above its row, so the buttons get the full width. */
      @media (max-width: 575.98px) {
         .ccp-row {
            flex-direction: column;
            align-items: stretch;
            gap: 0.25rem;
         }

         .ccp-label {
            flex: none;
            padding-left: 0.15rem;
         }
      }

      @keyframes ccp-in {
         from {
            opacity: 0;
            transform: translateY(0.4rem);
         }
      }
   `,
   imports: [FaIconComponent],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatCommandParamsComponent {
   private readonly watchedForums = toSignal(inject(EssentialDataService).getWatchedForums(), {
      initialValue: [],
   });

   public readonly spec = input.required<CommandParamsSpec>();
   /** The picked values by argument name; a missing one is the parameter's `initial`. */
   public readonly values = model<Record<string, string>>({});

   private readonly forumOptions = computed<CommandParamOption[]>(() => [
      { value: '', label: 'Mind' },
      ...(this.watchedForums() ?? [])
         .filter((forum) => !forum.deactivated)
         .map((forum) => ({ value: forum.disqusID, label: forum.name || forum.disqusID })),
   ]);

   public readonly rows = computed(() =>
      this.spec().params.map((param: CommandParamSpec) => ({
         param,
         options: param.options === 'forums' ? this.forumOptions() : param.options,
      })),
   );

   public pick(name: string, value: string): void {
      this.values.update((values) => ({ ...values, [name]: value }));
   }
}
