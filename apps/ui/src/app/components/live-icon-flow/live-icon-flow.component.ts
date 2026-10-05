import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ITickEvent } from '@app/interfaces';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { environment } from 'environments/environment';
import { LiveDataService } from './../../services/live-data.service';

interface IFlowParticle {
   readonly id: number;
   readonly icon: string | null;
   readonly thumbUrl: string | null;
   readonly top: string;
   readonly size: string;
   readonly duration: string;
   readonly bobDuration: string;
   readonly bobDelay: string;
}

const MAX_PARTICLES = 30;
const TRAVEL_ANIMATION_NAME = 'flow-travel';
const REGORING_ICON = 'quote-left';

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
            <span class="flow-badge">
               @if (particle.thumbUrl) {
                  <img class="flow-thumb" [src]="particle.thumbUrl" alt="" />
               } @else if (particle.icon) {
                  <fa-icon [icon]="particle.icon" />
               }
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

      // This component lives in the header for the whole app lifetime, so it owns
      // the regorings room: it stays open while the app runs.
      liveDataService.startLiveRegorings();
      liveDataService.tickEvents.pipe(takeUntilDestroyed()).subscribe((tick) => this.spawn(tick));
      liveDataService.regoringEvents
         .pipe(takeUntilDestroyed())
         .subscribe(() => this.spawnParticle(REGORING_ICON, null));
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

   // #region Private Methods (4)

   private spawn(tick: ITickEvent) {
      const icon = this.iconOf(tick);
      const thumbUrl = this.mediaThumbUrlOf(tick);
      this.spawnParticle(icon, thumbUrl);
   }

   private spawnParticle(icon: string | null, thumbUrl: string | null) {
      if (!icon && !thumbUrl) {
         return;
      }
      const particle: IFlowParticle = {
         id: this.nextId++,
         icon,
         thumbUrl,
         top: `${this.randomBetween(12, 78)}%`,
         size: `${this.randomBetween(1.15, 2.05)}rem`,
         duration: `${this.randomBetween(9, 14)}s`,
         bobDuration: `${this.randomBetween(1.3, 2.3)}s`,
         bobDelay: `${-this.randomBetween(0, 2.3)}s`,
      };
      this.particles.update((list) => {
         const roomed = list.length >= MAX_PARTICLES ? list.slice(1) : list;
         return [...roomed, particle];
      });
   }

   private iconOf(tick: ITickEvent): string | null {
      if (tick.eventType === 'COMMENT') {
         return 'comments';
      }
      if (tick.eventType === 'TYPING') {
         return 'keyboard';
      }
      if (tick.eventType === 'VOTE') {
         return tick.voteDirection === -1 ? 'thumbs-down' : 'thumbs-up';
      }
      return null;
   }

   // Mirrors MediaDataService.getSavedMediaSrc for a thumbnail resolved by media name.
   private mediaThumbUrlOf(tick: ITickEvent): string | null {
      if (tick.eventType !== 'MEDIA' || !tick.mediaPath) {
         return null;
      }
      const cleanName = tick.mediaPath.replace(/\\/g, '/');
      return `${environment.mediaBaseUrl}/spect-media/thumbnails/${cleanName}`;
   }

   private randomBetween(min: number, max: number): number {
      return min + Math.random() * (max - min);
   }

   // #endregion Private Methods (3)
}
