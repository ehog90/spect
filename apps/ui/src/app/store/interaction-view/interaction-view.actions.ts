import { InteractionViewKind } from './interaction-view.model';

export class SetInteractionViewAutoRotate {
   static readonly type = '[InteractionView] Set Auto Rotate';

   constructor(
      public readonly view: InteractionViewKind,
      public readonly autoRotate: boolean,
   ) {}
}

export class SetInteractionViewBadgeDistance {
   static readonly type = '[InteractionView] Set Badge Distance';

   constructor(
      public readonly view: InteractionViewKind,
      public readonly badgeDistance: number,
   ) {}
}

export class SetInteractionViewEdgeThickness {
   static readonly type = '[InteractionView] Set Edge Thickness';

   constructor(
      public readonly view: InteractionViewKind,
      public readonly edgeThickness: number,
   ) {}
}

export class SetInteractionViewCountInfluence {
   static readonly type = '[InteractionView] Set Count Influence';

   constructor(
      public readonly view: InteractionViewKind,
      public readonly countInfluence: number,
   ) {}
}

export class ResetInteractionViewLines {
   static readonly type = '[InteractionView] Reset Lines';

   constructor(public readonly view: InteractionViewKind) {}
}

export class SetInteractionViewClusterCliques {
   static readonly type = '[InteractionView] Set Cluster Cliques';

   constructor(public readonly clusterCliques: boolean) {}
}

export class SetInteractionViewBridgeLovedHated {
   static readonly type = '[InteractionView] Set Bridge Loved Hated';

   constructor(public readonly bridgeLovedHated: boolean) {}
}

export class SetInteractionViewArrowsOn {
   static readonly type = '[InteractionView] Set Arrows On';

   constructor(public readonly arrowsOn: boolean) {}
}
