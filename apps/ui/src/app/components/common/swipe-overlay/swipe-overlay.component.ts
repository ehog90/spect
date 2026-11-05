import { Component, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-swipe-overlay',
   standalone: true,
   imports: [CommonModule, FaIconComponent],
   template: `
      @if (progress() > 0) {
         <div class="swipe-overlay" [class]="'swipe-' + direction()">
            <div class="swipe-indicator left">
               <div class="swipe-icon">
                  <fa-icon [icon]="['fas', 'arrow-left']" />
               </div>
               <div class="swipe-label">{{ leftLabel() }}</div>
            </div>
            <div class="swipe-indicator right">
               <div class="swipe-icon">
                  <fa-icon [icon]="['fas', 'arrow-right']" />
               </div>
               <div class="swipe-label">{{ rightLabel() }}</div>
            </div>
         </div>
      }
   `,
   styles: [
      `
         :host {
            display: block;
            --swipe-progress: 0;

            &.swipe-active {
               --swipe-progress: var(--progress, 0);
            }
         }

         .swipe-overlay {
            position: absolute;
            inset: 0;
            display: flex;
            pointer-events: none;
            z-index: 10;
            border-radius: inherit;
            overflow: hidden;
            will-change: contents;
            transform: translateZ(0);
         }

         .swipe-indicator {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 0.75rem;
            font-size: 0.9rem;
            font-weight: 600;
            opacity: 0;
            transition: opacity 0.2s ease;
            will-change: opacity;
            transform: translateZ(0);

            &.left {
               background: linear-gradient(90deg, rgba(59, 130, 246, 0.15) 0%, transparent 100%);
            }

            &.right {
               background: linear-gradient(90deg, transparent 0%, rgba(34, 197, 94, 0.15) 100%);
            }
         }

         .swipe-left {
            .left {
               opacity: var(--swipe-progress, 0);
               animation: swipe-indicator-in-left 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
            }
         }

         .swipe-right {
            .right {
               opacity: var(--swipe-progress, 0);
               animation: swipe-indicator-in-right 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
            }
         }

         .swipe-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 2.5rem;
            height: 2.5rem;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(8px);
            border: 2px solid rgba(255, 255, 255, 0.2);
            font-size: 1.25rem;
            will-change: transform;
            transform: translateZ(0);
            box-shadow: 0 0 1.5rem rgba(0, 0, 0, 0.2);
         }

         .swipe-left .swipe-icon {
            color: #3b82f6;
            animation: icon-pulse-left 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) infinite;
         }

         .swipe-right .swipe-icon {
            color: #22c55e;
            animation: icon-pulse-right 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) infinite;
         }

         .swipe-label {
            font-size: 0.75rem;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            opacity: 0.9;
            will-change: transform;
            transform: translateZ(0);
         }

         @keyframes swipe-indicator-in-left {
            from {
               opacity: 0;
               transform: translateX(-2rem) translateZ(0);
            }
            to {
               opacity: 1;
               transform: translateX(0) translateZ(0);
            }
         }

         @keyframes swipe-indicator-in-right {
            from {
               opacity: 0;
               transform: translateX(2rem) translateZ(0);
            }
            to {
               opacity: 1;
               transform: translateX(0) translateZ(0);
            }
         }

         @keyframes icon-pulse-left {
            0% {
               transform: scale(1) translateX(0) translateZ(0);
               box-shadow: 0 0 1.5rem rgba(59, 130, 246, 0.3);
            }
            50% {
               transform: scale(1.08) translateX(-0.3rem) translateZ(0);
               box-shadow: 0 0 2rem rgba(59, 130, 246, 0.6);
            }
            100% {
               transform: scale(1) translateX(0) translateZ(0);
               box-shadow: 0 0 1.5rem rgba(59, 130, 246, 0.3);
            }
         }

         @keyframes icon-pulse-right {
            0% {
               transform: scale(1) translateX(0) translateZ(0);
               box-shadow: 0 0 1.5rem rgba(34, 197, 94, 0.3);
            }
            50% {
               transform: scale(1.08) translateX(0.3rem) translateZ(0);
               box-shadow: 0 0 2rem rgba(34, 197, 94, 0.6);
            }
            100% {
               transform: scale(1) translateX(0) translateZ(0);
               box-shadow: 0 0 1.5rem rgba(34, 197, 94, 0.3);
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
}
