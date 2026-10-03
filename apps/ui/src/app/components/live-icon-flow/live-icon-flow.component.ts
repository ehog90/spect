import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ITickEvent } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { LiveDataService } from './../../services/live-data.service';

type FlowKind = 'comment' | 'upvote' | 'downvote' | 'typing';

interface IFlowParticle {
   readonly id: number;
   readonly icon: string;
   readonly kind: FlowKind;
   readonly top: string;
   readonly size: string;
   readonly duration: string;
   readonly bobDuration: string;
   readonly bobDelay: string;
}

const MAX_PARTICLES = 30;
const TRAVEL_ANIMATION_NAME = 'flow-travel';

const KIND_CONFIG: Record<FlowKind, { icon: string }> = {
   comment: { icon: 'comments' },
   upvote: { icon: 'thumbs-up' },
   downvote: { icon: 'thumbs-down' },
   typing: { icon: 'keyboard' },
};

@Component({
   selector: 'regor-live-icon-flow',
   template: `
      @for (particle of particles(); track particle.id) {
         <span
            class="flow-item"
            [style.top]="particle.top"
            [style.--flow-size]="particle.size"
            [style.--flow-duration]="particle.duration"
            [style.--flow-bob-duration]="particle.bobDuration"
            [style.--flow-bob-delay]="particle.bobDelay"
            (animationend)="onAnimationEnd(particle.id, $event)"
         >
            <span class="flow-badge flow-badge-{{ particle.kind }}">
               <fa-icon [icon]="particle.icon" />
            </span>
         </span>
      }
   `,
   styleUrls: ['./live-icon-flow.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [FaIconComponent],
   host: { 'aria-hidden': 'true' },
})
export class LiveIconFlowComponent {
   // #region Properties (2)

   public readonly particles = signal<IFlowParticle[]>([]);
   private nextId = 0;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {
      const liveDataService = inject(LiveDataService);

      liveDataService.tickEvents.pipe(takeUntilDestroyed()).subscribe((tick) => this.spawn(tick));
   }

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public onAnimationEnd(id: number, event: AnimationEvent) {
      // The bob animation also bubbles animationend; only the horizontal travel frees a particle.
      if (event.animationName !== TRAVEL_ANIMATION_NAME) {
         return;
      }
      this.particles.update((list) => list.filter((particle) => particle.id !== id));
   }

   // #endregion Public Methods (1)

   // #region Private Methods (3)

   private spawn(tick: ITickEvent) {
      const kind = this.kindOf(tick);
      if (!kind) {
         return;
      }
      const particle: IFlowParticle = {
         id: this.nextId++,
         icon: KIND_CONFIG[kind].icon,
         kind,
         top: `${this.randomBetween(12, 78)}%`,
         size: `${this.randomBetween(1.15, 2.05)}rem`,
         duration: `${this.randomBetween(5.5, 9.5)}s`,
         bobDuration: `${this.randomBetween(0.9, 1.7)}s`,
         bobDelay: `${-this.randomBetween(0, 1.7)}s`,
      };
      this.particles.update((list) => {
         const roomed = list.length >= MAX_PARTICLES ? list.slice(1) : list;
         return [...roomed, particle];
      });
   }

   private kindOf(tick: ITickEvent): FlowKind | null {
      if (tick.eventType === 'COMMENT') {
         return 'comment';
      }
      if (tick.eventType === 'TYPING') {
         return 'typing';
      }
      if (tick.eventType === 'VOTE') {
         return tick.voteDirection === -1 ? 'downvote' : 'upvote';
      }
      return null;
   }

   private randomBetween(min: number, max: number): number {
      return min + Math.random() * (max - min);
   }

   // #endregion Private Methods (3)
}
