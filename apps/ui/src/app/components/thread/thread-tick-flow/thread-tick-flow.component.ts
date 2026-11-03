import { Component, OnInit, inject, input, signal } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { filter } from 'rxjs/operators';

import { ITickEvent } from '../../../interfaces';
import { LiveDataService } from '../../../services/live-data.service';

type TickTone = 'thread-flow-up' | 'thread-flow-down' | 'thread-flow-comment';

interface IThreadFlowParticle {
   readonly id: number;
   readonly icon: string;
   readonly tone: TickTone;
   readonly offset: string;
}

const MAX_FLOW_PARTICLES = 12;

@UntilDestroy()
@Component({
   selector: 'regor-thread-tick-flow',
   template: `
      @for (particle of particles(); track particle.id) {
         <span
            [class]="'thread-flow-item ' + particle.tone"
            [style.--flow-offset]="particle.offset"
            (animationend)="onAnimationEnd(particle.id)"
         >
            <fa-icon [icon]="particle.icon" />
         </span>
      }
   `,
   styleUrls: ['./thread-tick-flow.component.scss'],
   imports: [FaIconComponent],
   host: { 'aria-hidden': 'true' },
})
export class ThreadTickFlowComponent implements OnInit {
   private readonly liveDataService = inject(LiveDataService);
   private nextId = 0;

   public readonly threadId = input.required<string>();
   public readonly particles = signal<IThreadFlowParticle[]>([]);

   public ngOnInit(): void {
      this.liveDataService.tickEvents
         .pipe(
            filter((tick) => tick.threadId === this.threadId()),
            untilDestroyed(this),
         )
         .subscribe((tick) => {
            const flow = this.flowOf(tick);
            if (flow) {
               this.spawn(flow.icon, flow.tone);
            }
         });
   }

   public onAnimationEnd(id: number): void {
      this.particles.update((list) => list.filter((particle) => particle.id !== id));
   }

   private flowOf(tick: ITickEvent): { icon: string; tone: TickTone } | null {
      if (tick.eventType === 'COMMENT') {
         return { icon: 'comment', tone: 'thread-flow-comment' };
      }
      if (tick.eventType === 'VOTE' && tick.voteDirection === 1) {
         return { icon: 'thumbs-up', tone: 'thread-flow-up' };
      }
      if (tick.eventType === 'VOTE' && tick.voteDirection === -1) {
         return { icon: 'thumbs-down', tone: 'thread-flow-down' };
      }
      return null;
   }

   private spawn(icon: string, tone: TickTone): void {
      const particle: IThreadFlowParticle = {
         id: this.nextId++,
         icon,
         tone,
         offset: `${(Math.random() * 2 - 1) * 0.6}rem`,
      };
      this.particles.update((list) => {
         const roomed = list.length >= MAX_FLOW_PARTICLES ? list.slice(1) : list;
         return [...roomed, particle];
      });
   }
}
