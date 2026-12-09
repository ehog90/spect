import { Component, computed, inject, input } from '@angular/core';
import { User, UserActivity } from '@app/types/user.type';
import { AvatarPaletteService } from '@services/avatar-palette.service';
import { HeatmapComponent } from '../heatmap/heatmap.component';

@Component({
   selector: 'regor-heatmap-dialog',
   host: {
      '[style.--sheet-dark]': 'palette()?.dark ?? null',
      '[style.--hm-accent]': 'palette()?.light ?? null',
   },
   template: `
      <div class="hd-body">
         @if (userData(); as user) {
            <regor-heatmap [userId]="user.userId" [activity]="activity()" [animations]="false" />
         } @else {
            <p class="hd-empty">
               A felhasználói adatok nem állnak még rendelkezésre (a cache tölt), így a hőtérkép még nem
               elérhető.
            </p>
         }
      </div>
   `,
   styleUrl: './heatmap-dialog.component.scss',
   imports: [HeatmapComponent],
})
export class HeatmapDialogComponent {
   private readonly paletteService = inject(AvatarPaletteService);

   public readonly activity = input<UserActivity | null | undefined>(null);
   public readonly userData = input<User | null | undefined>(null);
   // Only known once the user's avatar has been loaded somewhere in the app.
   protected readonly palette = computed(() => {
      const userName = this.userData()?.lastKnownNames?.userName;
      return userName ? this.paletteService.forUser(userName) : null;
   });
}
