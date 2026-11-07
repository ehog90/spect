import { Injectable } from '@angular/core';
import { Action, createSelector, Selector, State, StateContext } from '@ngxs/store';
import {
   InteractionViewKind,
   InteractionViewStateModel,
   MeshViewSettings,
   ReplayViewSettings,
} from './interaction-view.model';
import * as interactionViewActions from './interaction-view.actions';

export const BADGE_DISTANCE_MIN = 0.5;
export const BADGE_DISTANCE_MAX = 3;
export const BADGE_DISTANCE_STEP = 0.05;
export const DEFAULT_BADGE_DISTANCE = 1;

export const EDGE_THICKNESS_MIN = 0.25;
export const EDGE_THICKNESS_MAX = 4;
export const EDGE_THICKNESS_STEP = 0.05;
export const DEFAULT_EDGE_THICKNESS = 1;

export const COUNT_INFLUENCE_MIN = 0;
export const COUNT_INFLUENCE_MAX = 2;
export const COUNT_INFLUENCE_STEP = 0.1;
export const DEFAULT_COUNT_INFLUENCE = 1;

const DEFAULT_LINES = {
   autoRotate: false,
   badgeDistance: DEFAULT_BADGE_DISTANCE,
   edgeThickness: DEFAULT_EDGE_THICKNESS,
   countInfluence: DEFAULT_COUNT_INFLUENCE,
};

const DEFAULT_MESH: MeshViewSettings = {
   ...DEFAULT_LINES,
   clusterCliques: false,
   bridgeLovedHated: false,
};

const DEFAULT_REPLAY: ReplayViewSettings = {
   ...DEFAULT_LINES,
   arrowsOn: true,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Persisted slices may predate a key, so every read falls back to the defaults. */
const meshOf = (state: InteractionViewStateModel): MeshViewSettings => ({ ...DEFAULT_MESH, ...state?.mesh });
const replayOf = (state: InteractionViewStateModel): ReplayViewSettings => ({
   ...DEFAULT_REPLAY,
   ...state?.replay,
});

@State<InteractionViewStateModel>({
   name: 'interactionView',
   defaults: {
      mesh: DEFAULT_MESH,
      replay: DEFAULT_REPLAY,
   },
})
@Injectable()
export class InteractionViewState {
   // #region Selectors

   /** Selects a single mesh setting, so consumers only react to that value. */
   public static mesh<K extends keyof MeshViewSettings>(key: K) {
      return createSelector([InteractionViewState], (state: InteractionViewStateModel) => meshOf(state)[key]);
   }

   /** Selects a single replay setting, so consumers only react to that value. */
   public static replay<K extends keyof ReplayViewSettings>(key: K) {
      return createSelector(
         [InteractionViewState],
         (state: InteractionViewStateModel) => replayOf(state)[key],
      );
   }

   @Selector([InteractionViewState])
   public static getMesh(state: InteractionViewStateModel) {
      return meshOf(state);
   }

   @Selector([InteractionViewState])
   public static getReplay(state: InteractionViewStateModel) {
      return replayOf(state);
   }

   // #endregion Selectors

   // #region Actions

   @Action(interactionViewActions.SetInteractionViewAutoRotate)
   public setAutoRotate(
      ctx: StateContext<InteractionViewStateModel>,
      { view, autoRotate }: interactionViewActions.SetInteractionViewAutoRotate,
   ) {
      this.patchView(ctx, view, { autoRotate });
   }

   @Action(interactionViewActions.SetInteractionViewBadgeDistance)
   public setBadgeDistance(
      ctx: StateContext<InteractionViewStateModel>,
      { view, badgeDistance }: interactionViewActions.SetInteractionViewBadgeDistance,
   ) {
      this.patchView(ctx, view, {
         badgeDistance: clamp(badgeDistance, BADGE_DISTANCE_MIN, BADGE_DISTANCE_MAX),
      });
   }

   @Action(interactionViewActions.SetInteractionViewEdgeThickness)
   public setEdgeThickness(
      ctx: StateContext<InteractionViewStateModel>,
      { view, edgeThickness }: interactionViewActions.SetInteractionViewEdgeThickness,
   ) {
      this.patchView(ctx, view, {
         edgeThickness: clamp(edgeThickness, EDGE_THICKNESS_MIN, EDGE_THICKNESS_MAX),
      });
   }

   @Action(interactionViewActions.SetInteractionViewCountInfluence)
   public setCountInfluence(
      ctx: StateContext<InteractionViewStateModel>,
      { view, countInfluence }: interactionViewActions.SetInteractionViewCountInfluence,
   ) {
      this.patchView(ctx, view, {
         countInfluence: clamp(countInfluence, COUNT_INFLUENCE_MIN, COUNT_INFLUENCE_MAX),
      });
   }

   @Action(interactionViewActions.ResetInteractionViewLines)
   public resetLines(
      ctx: StateContext<InteractionViewStateModel>,
      { view }: interactionViewActions.ResetInteractionViewLines,
   ) {
      this.patchView(ctx, view, {
         badgeDistance: DEFAULT_BADGE_DISTANCE,
         edgeThickness: DEFAULT_EDGE_THICKNESS,
         countInfluence: DEFAULT_COUNT_INFLUENCE,
      });
   }

   @Action(interactionViewActions.SetInteractionViewClusterCliques)
   public setClusterCliques(
      ctx: StateContext<InteractionViewStateModel>,
      { clusterCliques }: interactionViewActions.SetInteractionViewClusterCliques,
   ) {
      this.patchView(ctx, 'mesh', { clusterCliques });
   }

   @Action(interactionViewActions.SetInteractionViewBridgeLovedHated)
   public setBridgeLovedHated(
      ctx: StateContext<InteractionViewStateModel>,
      { bridgeLovedHated }: interactionViewActions.SetInteractionViewBridgeLovedHated,
   ) {
      this.patchView(ctx, 'mesh', { bridgeLovedHated });
   }

   @Action(interactionViewActions.SetInteractionViewArrowsOn)
   public setArrowsOn(
      ctx: StateContext<InteractionViewStateModel>,
      { arrowsOn }: interactionViewActions.SetInteractionViewArrowsOn,
   ) {
      this.patchView(ctx, 'replay', { arrowsOn });
   }

   // #endregion Actions

   private patchView(
      { getState, patchState }: StateContext<InteractionViewStateModel>,
      view: InteractionViewKind,
      patch: Partial<MeshViewSettings & ReplayViewSettings>,
   ) {
      const state = getState();
      patchState(
         view === 'mesh'
            ? { mesh: { ...meshOf(state), ...patch } }
            : { replay: { ...replayOf(state), ...patch } },
      );
   }
}
