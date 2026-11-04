import { Component, input } from '@angular/core';
import { User, UserActivity } from '@app/types/user.type';
import { HeatmapComponent } from '../heatmap/heatmap.component';

@Component({
   selector: 'regor-heatmap-dialog',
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
   public readonly activity = input<UserActivity | null | undefined>(null);
   public readonly userData = input<User | null | undefined>(null);
}
