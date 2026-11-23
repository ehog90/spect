import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { PosterProgressReporter, PosterStep, PosterStepId } from '@app/types/cadre-poster.type';
import { User } from '@app/types/user.type';
import { SetCadreSheetPosterDays } from '@app/store/cadre-sheet/cadre-sheet.actions';
import { CadreSheetState, POSTER_DAYS_MAX, POSTER_DAYS_MIN } from '@app/store/cadre-sheet/cadre-sheet.state';
import { SpectLogoComponent } from '@components/spect-logo/spect-logo.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
   CadrePosterPalette,
   loadSvgImage,
   renderCadrePosterPng,
   serializeLogo,
} from '@helpers/cadre-poster.helper';
import { Store } from '@ngxs/store';
import { CadrePosterDataService } from '@services/data/cadre-poster-data.service';
import { ToastService } from '@services/toast.service';
import { UiButtonComponent } from '../../ui/button/ui-button.component';

/** Relative duration of each step, so the overall bar does not stall on a quick one. */
const STEP_DEFINITIONS: { id: PosterStepId; label: string; weight: number }[] = [
   { id: 'activity', label: 'Hőtérkép adatai', weight: 2 },
   { id: 'benchmark', label: 'Elfogadottság előzményei', weight: 1 },
   { id: 'avatar', label: 'Profilkép', weight: 1 },
   { id: 'images', label: 'Legutóbbi képek', weight: 3 },
   { id: 'wordCloud', label: 'Szófelhő', weight: 2 },
   { id: 'render', label: 'Kép összeállítása', weight: 2 },
];
const STEP_WEIGHTS = new Map(STEP_DEFINITIONS.map((step) => [step.id, step.weight]));
const TOTAL_WEIGHT = STEP_DEFINITIONS.reduce((sum, step) => sum + step.weight, 0);
const PAINT_DELAY_MS = 30;

const DAY_PRESETS = [7, 14, 30, 90, 180, 365];

const initialSteps = (): PosterStep[] =>
   STEP_DEFINITIONS.map(({ id, label }) => ({ id, label, status: 'pending', progress: 0, detail: null }));

/** Replaces characters that are not allowed in file names on Windows and macOS. */
function sanitizeFileName(name: string): string {
   return name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'felhasznalo';
}

/** Lets the progress paint before the next heavy, synchronous step. */
const afterPaint = () => new Promise<void>((resolve) => setTimeout(resolve, PAINT_DELAY_MS));

@Component({
   selector: 'regor-cadre-poster-panel',
   templateUrl: './cadre-poster-panel.component.html',
   styleUrl: './cadre-poster-panel.component.scss',
   imports: [FaIconComponent, UiButtonComponent, SpectLogoComponent, DecimalPipe],
})
export class CadrePosterPanelComponent {
   private readonly store = inject(Store);
   private readonly dataService = inject(CadrePosterDataService);
   private readonly toastService = inject(ToastService);
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   /** Hidden spect logo whose SVG is copied into the downloadable poster. */
   private readonly logo = viewChild('posterLogo', { read: ElementRef });

   public readonly user = input.required<User>();
   /** Avatar-derived colours of the sheet; the theme colours are used while it is unavailable. */
   public readonly palette = input<CadrePosterPalette | null>(null);

   protected readonly presets = DAY_PRESETS;
   protected readonly minDays = POSTER_DAYS_MIN;
   protected readonly maxDays = POSTER_DAYS_MAX;
   protected readonly days = this.store.selectSignal(CadreSheetState.getPosterDays);
   protected readonly isGenerating = signal(false);
   /** Null until the first run; the last run stays visible afterwards. */
   protected readonly steps = signal<PosterStep[] | null>(null);
   protected readonly overall = computed(() => {
      const steps = this.steps();
      if (!steps) {
         return 0;
      }
      const done = steps.reduce((sum, step) => sum + step.progress * (STEP_WEIGHTS.get(step.id) ?? 0), 0);
      return Math.min(1, done / TOTAL_WEIGHT);
   });
   protected readonly failedSteps = computed(
      () => this.steps()?.filter((step) => step.status === 'error') ?? [],
   );

   protected setDays(value: number) {
      if (Number.isFinite(value)) {
         this.store.dispatch(new SetCadreSheetPosterDays(value));
      }
   }

   protected onDaysInput(input: HTMLInputElement) {
      this.setDays(input.valueAsNumber);
      // Shows the clamped value even when the stored one did not change.
      input.value = String(this.days());
   }

   public async download() {
      if (this.isGenerating()) {
         return;
      }
      const user = this.user();
      const days = this.days();
      const report: PosterProgressReporter = (id, update) =>
         this.steps.update(
            (steps) => steps?.map((step) => (step.id === id ? { ...step, ...update } : step)) ?? null,
         );

      this.isGenerating.set(true);
      this.steps.set(initialSteps());
      try {
         const palette = this.resolvePalette();
         const data = await this.dataService.load(user, days, report);

         report('render', { status: 'active', progress: 0.1, detail: 'Logó előkészítése' });
         await afterPaint();
         const logoSvg = this.logo()?.nativeElement.querySelector('svg');
         const logo = logoSvg ? await loadSvgImage(serializeLogo(logoSvg, palette.light)) : null;

         report('render', { progress: 0.4, detail: 'Rajzolás és exportálás' });
         await afterPaint();
         const title = user.customName || user.lastKnownNames.displayName;
         const blob = await renderCadrePosterPng(
            {
               title,
               days,
               palette,
               avatar: data.avatar,
               activity: data.activity,
               benchmarkHistory: data.benchmarkHistory,
               reputation: user.benchmark?.reputation ?? null,
               images: data.images,
               wordCloud: data.wordCloud,
               logo,
               generatedAt: new Date(),
            },
            () => report('render', { progress: 0.7, detail: 'Méret csökkentése (max. 4 MB)' }),
         );
         const stamp = new Date().toLocaleDateString('sv-SE');
         this.saveBlob(blob, `${sanitizeFileName(title)}-kaderlap-${days}nap-${stamp}.png`);
         report('render', { status: 'done', progress: 1, detail: null });

         const missing = this.failedSteps().map((step) => step.label.toLowerCase());
         if (missing.length > 0) {
            this.toastService.warning(
               `A káderlap elkészült, de néhány adat hiányzik: ${missing.join(', ')}.`,
               user.lastKnownNames.displayName,
            );
         }
      } catch {
         this.steps.update(
            (steps) =>
               steps?.map((step) =>
                  step.status === 'active' || step.id === 'render'
                     ? { ...step, status: 'error', detail: 'Megszakadt' }
                     : step,
               ) ?? null,
         );
         this.toastService.error('A káderlap képe nem készíthető el.', user.lastKnownNames.displayName);
      } finally {
         this.isGenerating.set(false);
      }
   }

   /** Falls back to the theme colours while the avatar palette is unavailable (no avatar, or it failed to load). */
   private resolvePalette(): CadrePosterPalette {
      const palette = this.palette();
      if (palette) {
         return palette;
      }
      const light = getComputedStyle(this.host.nativeElement).getPropertyValue('--bs-primary').trim();
      return { dark: '#14171a', light };
   }

   private saveBlob(blob: Blob, fileName: string) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url));
   }
}
