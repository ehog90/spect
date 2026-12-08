import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
   selector: 'regor-swipe-overlay',
   standalone: true,
   imports: [CommonModule],
   template: `
      @if (progress() > 0) {
         <div
            class="swipe-overlay"
            [class]="'swipe-' + direction()"
            [style.color]="accentColor() || 'currentColor'"
         >
            <div class="action left">
               <div class="action-icon">
                  <ng-content select="[swipe-left-icon]" />
               </div>
               <span class="action-label">{{ leftLabel() }}</span>
            </div>
            <div class="action right">
               <div class="action-icon">
                  <ng-content select="[swipe-right-icon]" />
               </div>
               <span class="action-label">{{ rightLabel() }}</span>
            </div>
         </div>
      }
   `,
   styles: [
      `
         :host {
            display: block;
            position: absolute;
            inset: 0;
            border-radius: inherit;
            overflow: hidden;
            pointer-events: none;
            z-index: 10;
         }

         .swipe-overlay {
            width: 100%;
            height: 100%;
            pointer-events: none;
            backdrop-filter: blur(8px) saturate(140%);
            -webkit-backdrop-filter: blur(8px) saturate(140%);
         }

         .swipe-left {
            background: linear-gradient(
               to right,
               rgba(255, 255, 255, 0.08) 0%,
               rgba(255, 255, 255, 0.03) 40%,
               transparent 70%
            );
            box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.15);
         }

         .swipe-right {
            background: linear-gradient(
               to left,
               rgba(255, 255, 255, 0.08) 0%,
               rgba(255, 255, 255, 0.03) 40%,
               transparent 70%
            );
            box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.15);
         }

         .action {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.5rem;
            width: 5rem;
            opacity: 0;
         }

         .action.left {
            left: 1rem;
         }

         .action.right {
            right: 1rem;
         }

         .swipe-left .action.left {
            opacity: 1;
            animation: enterLeft 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) both;
         }

         .swipe-right .action.right {
            opacity: 1;
            animation: enterRight 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) both;
         }

         .action-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 3rem;
            height: 3rem;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.12);
            backdrop-filter: blur(16px) saturate(180%);
            -webkit-backdrop-filter: blur(16px) saturate(180%);
            border: 1px solid rgba(255, 255, 255, 0.35);
            box-shadow:
               0 4px 16px rgba(0, 0, 0, 0.18),
               inset 0 1px 0 rgba(255, 255, 255, 0.45),
               inset 0 -1px 0 rgba(0, 0, 0, 0.08);
            font-size: 1.25rem;
            animation: pulse 1.4s ease-in-out infinite;

            ::ng-deep svg {
               width: 1.15rem;
               height: 1.15rem;
               fill: currentColor;
               filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2));
            }
         }

         .action-label {
            font-size: 0.68rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 1px;
            text-shadow:
               0 1px 0 rgba(0, 0, 0, 0.35),
               0 0 12px rgba(0, 0, 0, 0.2);
            white-space: nowrap;
         }

         @keyframes enterLeft {
            from {
               opacity: 0;
               transform: translateY(-50%) translateX(-0.75rem) scale(0.75);
            }
            to {
               opacity: 1;
               transform: translateY(-50%) translateX(0) scale(1);
            }
         }

         @keyframes enterRight {
            from {
               opacity: 0;
               transform: translateY(-50%) translateX(0.75rem) scale(0.75);
            }
            to {
               opacity: 1;
               transform: translateY(-50%) translateX(0) scale(1);
            }
         }

         @keyframes pulse {
            0%, 100% { transform: scale(1); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -1px 0 rgba(0, 0, 0, 0.08); }
            50% { transform: scale(1.1); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -1px 0 rgba(0, 0, 0, 0.08); }
         }

         @media (max-width: 575.98px) {
            .action {
               gap: 0.35rem;
               width: 4rem;
            }

            .action.left {
               left: 0.5rem;
            }

            .action.right {
               right: 0.5rem;
            }

            .action-icon {
               width: 2.4rem;
               height: 2.4rem;
               font-size: 1rem;
            }

            .action-label {
               font-size: 0.6rem;
               letter-spacing: 0.5px;
            }
         }

         @media (prefers-reduced-motion: reduce) {
            .action-icon {
               animation: none !important;
            }
         }
      `,
   ],
})
export class SwipeOverlayComponent {
   progress = input(0);
   direction = input<'left' | 'right' | null>(null);
   leftLabel = input('');
   rightLabel = input('');
   accentColor = input<string | null>(null);
}
