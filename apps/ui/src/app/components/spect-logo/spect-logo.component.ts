import {
   ChangeDetectionStrategy,
   Component,
   DestroyRef,
   ElementRef,
   OnInit,
   inject,
   input,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ITickEvent } from '../../interfaces';
import { LiveDataService } from './../../services/live-data.service';

const BLINK_KEYFRAMES: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }];

const BLINK_TIMING: KeyframeAnimationOptions = {
   duration: 500,
   easing: 'ease-in-out',
};

const GLYPH_BY_EVENT: Partial<Record<ITickEvent['eventType'], string>> = {
   COMMENT: 'spect-c',
   MEDIA: 'spect-e',
   TYPING: 'spect-t',
};

@Component({
   selector: 'regor-spect-logo',
   templateUrl: './spect-logo.component.html',
   styleUrls: ['./spect-logo.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpectLogoComponent implements OnInit {
   private readonly liveDataService = inject(LiveDataService);
   private readonly destroyRef = inject(DestroyRef);

   public readonly inverseColor = input(false);

   private readonly svg = viewChild<ElementRef<SVGSVGElement>>('logo');

   /** In-flight blink per glyph, so re-triggers restart cleanly instead of stacking. */
   private readonly runningAnimations = new Map<string, Animation>();

   public ngOnInit(): void {
      this.liveDataService.tickEvents.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((tick) => {
         const glyphId = this.glyphFor(tick);
         if (glyphId) {
            this.animate(glyphId);
         }
      });
   }

   public animate(svgId: string): void {
      const target = this.svg()?.nativeElement.querySelector<SVGElement>(`#${CSS.escape(svgId)}`);
      if (!target) {
         return;
      }

      this.runningAnimations.get(svgId)?.cancel();

      const animation = target.animate(BLINK_KEYFRAMES, BLINK_TIMING);
      this.runningAnimations.set(svgId, animation);
      animation.finished
         .then(() => this.runningAnimations.delete(svgId))
         .catch(() => {
            /* cancelled by a re-trigger — already replaced in the map */
         });
   }

   private glyphFor(tick: ITickEvent): string | null {
      if (tick.eventType === 'VOTE') {
         return tick.voteDirection === 1 ? 'spect-s' : tick.voteDirection === -1 ? 'spect-p' : null;
      }
      return GLYPH_BY_EVENT[tick.eventType] ?? null;
   }
}
