import { Component, computed, inject, input } from '@angular/core';
import { Store } from '@ngxs/store';
import { InteractionViewKind } from '@app/store/interaction-view/interaction-view.model';
import {
   BADGE_DISTANCE_MAX,
   BADGE_DISTANCE_MIN,
   BADGE_DISTANCE_STEP,
   COUNT_INFLUENCE_MAX,
   COUNT_INFLUENCE_MIN,
   COUNT_INFLUENCE_STEP,
   EDGE_THICKNESS_MAX,
   EDGE_THICKNESS_MIN,
   EDGE_THICKNESS_STEP,
   InteractionViewState,
} from '@app/store/interaction-view/interaction-view.state';
import {
   ResetInteractionViewLines,
   SetInteractionViewArrowsOn,
   SetInteractionViewAutoRotate,
   SetInteractionViewBadgeDistance,
   SetInteractionViewBridgeLovedHated,
   SetInteractionViewClusterCliques,
   SetInteractionViewCountInfluence,
   SetInteractionViewEdgeThickness,
} from '@app/store/interaction-view/interaction-view.actions';
import { RangeSelectorComponent } from '../../range-selector/range-selector.component';
import { ToggleComponent } from '../../toggle/toggle.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';

/** Secondary options of the 3D interaction views, shown in a modal to keep the toolbars lean. */
@Component({
   selector: 'regor-interaction-view-settings',
   templateUrl: './interaction-view-settings.component.html',
   styleUrl: './interaction-view-settings.component.scss',
   imports: [RangeSelectorComponent, ToggleComponent, UiButtonComponent],
})
export class InteractionViewSettingsComponent {
   private readonly store = inject(Store);

   /** Which view the modal was opened from; selects that view's own settings. */
   public readonly variant = input<InteractionViewKind>('mesh');

   private readonly mesh = this.store.selectSignal(InteractionViewState.getMesh);
   private readonly replay = this.store.selectSignal(InteractionViewState.getReplay);
   private readonly current = computed(() => (this.variant() === 'mesh' ? this.mesh() : this.replay()));

   protected readonly autoRotate = computed(() => this.current().autoRotate);
   protected readonly badgeDistance = computed(() => this.current().badgeDistance);
   protected readonly edgeThickness = computed(() => this.current().edgeThickness);
   protected readonly countInfluence = computed(() => this.current().countInfluence);
   protected readonly clusterCliques = computed(() => this.mesh().clusterCliques);
   protected readonly bridgeLovedHated = computed(() => this.mesh().bridgeLovedHated);
   protected readonly arrowsOn = computed(() => this.replay().arrowsOn);

   protected readonly distanceMin = BADGE_DISTANCE_MIN;
   protected readonly distanceMax = BADGE_DISTANCE_MAX;
   protected readonly distanceStep = BADGE_DISTANCE_STEP;
   protected readonly thicknessMin = EDGE_THICKNESS_MIN;
   protected readonly thicknessMax = EDGE_THICKNESS_MAX;
   protected readonly thicknessStep = EDGE_THICKNESS_STEP;
   protected readonly influenceMin = COUNT_INFLUENCE_MIN;
   protected readonly influenceMax = COUNT_INFLUENCE_MAX;
   protected readonly influenceStep = COUNT_INFLUENCE_STEP;

   protected toggleAutoRotate(): void {
      this.store.dispatch(new SetInteractionViewAutoRotate(this.variant(), !this.autoRotate()));
   }

   protected toggleClusterCliques(): void {
      this.store.dispatch(new SetInteractionViewClusterCliques(!this.clusterCliques()));
   }

   protected toggleBridgeLovedHated(): void {
      this.store.dispatch(new SetInteractionViewBridgeLovedHated(!this.bridgeLovedHated()));
   }

   protected toggleArrows(): void {
      this.store.dispatch(new SetInteractionViewArrowsOn(!this.arrowsOn()));
   }

   protected setBadgeDistance(value: number): void {
      this.store.dispatch(new SetInteractionViewBadgeDistance(this.variant(), value));
   }

   protected setEdgeThickness(value: number): void {
      this.store.dispatch(new SetInteractionViewEdgeThickness(this.variant(), value));
   }

   protected setCountInfluence(value: number): void {
      this.store.dispatch(new SetInteractionViewCountInfluence(this.variant(), value));
   }

   protected resetLines(): void {
      this.store.dispatch(new ResetInteractionViewLines(this.variant()));
   }
}
