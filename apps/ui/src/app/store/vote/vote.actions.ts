import { ForumView, GlowCategory } from './vote.model';

export class SetVoteDaysBack {
   static readonly type = '[Vote] Set Days Back';

   constructor(public readonly daysBack: number) {}
}

export class SetVoteConnectionLimit {
   static readonly type = '[Vote] Set Connection Limit';

   constructor(public readonly connectionLimit: number) {}
}

export class SetVoteShowUp {
   static readonly type = '[Vote] Set Show Up';

   constructor(public readonly showUp: boolean) {}
}

export class SetVoteShowDown {
   static readonly type = '[Vote] Set Show Down';

   constructor(public readonly showDown: boolean) {}
}

export class SetVoteShowReply {
   static readonly type = '[Vote] Set Show Reply';

   constructor(public readonly showReply: boolean) {}
}

export class SetVoteAutoRotate {
   static readonly type = '[Vote] Set Auto Rotate';

   constructor(public readonly autoRotate: boolean) {}
}

export class SetVoteClusterCliques {
   static readonly type = '[Vote] Set Cluster Cliques';

   constructor(public readonly clusterCliques: boolean) {}
}

export class SetVoteBridgeLovedHated {
   static readonly type = '[Vote] Set Bridge Loved Hated';

   constructor(public readonly bridgeLovedHated: boolean) {}
}

export class SetVoteGlowCategory {
   static readonly type = '[Vote] Set Glow Category';

   constructor(public readonly glowCategory: GlowCategory | null) {}
}

export class SetVoteForumView {
   static readonly type = '[Vote] Set Forum View';

   constructor(public readonly forumView: ForumView) {}
}

export class SetVoteReplayMinutes {
   static readonly type = '[Vote] Set Replay Minutes';

   constructor(public readonly replayMinutes: number) {}
}
