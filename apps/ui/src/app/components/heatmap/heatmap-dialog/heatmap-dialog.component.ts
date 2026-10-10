import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IUser, IUserActivity } from '@app/interfaces';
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
   changeDetection: ChangeDetectionStrategy.OnPush,
   imports: [HeatmapComponent],
})
export class HeatmapDialogComponent {
   public readonly activity = input<IUserActivity | null | undefined>(null);
   public readonly userData = input<IUser | null | undefined>(null);
}
