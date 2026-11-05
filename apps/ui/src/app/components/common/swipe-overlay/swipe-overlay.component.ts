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
            <div class="swipe-action left">
               <div class="swipe-icon-wrapper">
                  <div class="swipe-icon">
                     <fa-icon [icon]="['fas', 'arrow-left']" />
                  </div>
               </div>
               <div class="swipe-text">{{ leftLabel() }}</div>
            </div>
            <div class="swipe-action right">
               <div class="swipe-icon-wrapper">
                  <div class="swipe-icon">
                     <fa-icon [icon]="['fas', 'arrow-right']" />
                  </div>
               </div>
               <div class="swipe-text">{{ rightLabel() }}</div>
            </div>
         </div>
      }
   `,
   styles: [
      `
         :host {
            display: block;
            --swipe-progress: 0;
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
            backdrop-filter: blur(2px);
         }

         .swipe-action {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1rem;
            opacity: 0;
            transition: opacity 0.2s ease;
            will-change: opacity;
            transform: translateZ(0);
            padding: 1rem;
         }

         .swipe-left {
            .left {
               opacity: var(--swipe-progress, 0);
               background: linear-gradient(
                  90deg,
                  rgba(59, 130, 246, 0.2) 0%,
                  transparent 100%
               );
               animation: slide-in-left 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
            }
         }

         .swipe-right {
            .right {
               opacity: var(--swipe-progress, 0);
               background: linear-gradient(
                  90deg,
                  transparent 0%,
                  rgba(34, 197, 94, 0.2) 100%
               );
               animation: slide-in-right 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
            }
         }

         .swipe-icon-wrapper {
            position: relative;
            width: 4rem;
            height: 4rem;
            display: flex;
            align-items: center;
            justify-content: center;
         }

         .swipe-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.12);
            backdrop-filter: blur(12px);
            border: 2px solid rgba(255, 255, 255, 0.25);
            font-size: 1.75rem;
            will-change: transform, box-shadow, background;
            transform: translateZ(0);
            box-shadow:
               0 0 0 0 rgba(255, 255, 255, 0.1),
               inset 0 1px 0 rgba(255, 255, 255, 0.3);
            transition: all 0.15s ease;
         }

         .swipe-left .swipe-icon {
            color: #3b82f6;
            animation: pulse-left 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) infinite;
         }

         .swipe-right .swipe-icon {
            color: #22c55e;
            animation: pulse-right 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) infinite;
         }

         .swipe-text {
            font-size: 0.9rem;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            opacity: 0.95;
            will-change: transform;
            transform: translateZ(0);
            text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
         }

         @keyframes slide-in-left {
            from {
               opacity: 0;
               transform: translateX(-1.5rem) translateZ(0);
            }
            to {
               opacity: 1;
               transform: translateX(0) translateZ(0);
            }
         }

         @keyframes slide-in-right {
            from {
               opacity: 0;
               transform: translateX(1.5rem) translateZ(0);
            }
            to {
               opacity: 1;
               transform: translateX(0) translateZ(0);
            }
         }

         @keyframes pulse-left {
            0% {
               transform: scale(1) translateZ(0);
               box-shadow:
                  0 0 0 0 rgba(59, 130, 246, 0.4),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
            50% {
               transform: scale(1.12) translateZ(0);
               box-shadow:
                  0 0 0 0.75rem rgba(59, 130, 246, 0),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
            100% {
               transform: scale(1) translateZ(0);
               box-shadow:
                  0 0 0 0 rgba(59, 130, 246, 0),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
         }

         @keyframes pulse-right {
            0% {
               transform: scale(1) translateZ(0);
               box-shadow:
                  0 0 0 0 rgba(34, 197, 94, 0.4),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
            50% {
               transform: scale(1.12) translateZ(0);
               box-shadow:
                  0 0 0 0.75rem rgba(34, 197, 94, 0),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
            100% {
               transform: scale(1) translateZ(0);
               box-shadow:
                  0 0 0 0 rgba(34, 197, 94, 0),
                  inset 0 1px 0 rgba(255, 255, 255, 0.3);
            }
         }

         @media (prefers-reduced-motion: reduce) {
            .swipe-icon,
            .swipe-action {
               animation: none !important;
               transition: none !important;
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
