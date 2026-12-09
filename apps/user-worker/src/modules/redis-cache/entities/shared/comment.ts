export class DisqusComment {
  public forumId: string;
  public parentCommentId?: string;
  public commentBody: CommentBody;
  public threadBody: ThreadBody;
  public unsavedMedia: LegacyMedia[];
  public images: CommentImage[];
  public votesData: CommentVote;
}

export class CommentBody {
  public disqusId: string;
  public time: Date;
  public message: CommentMessageBody;
  public author: CommentAuthorBody;
}

export class ThreadBody {
  public threadId: string;
  public name: string;
  public link: string;
  public created: Date;
  public slug: string;
}

export class CommentImage {
  public name: string;
  public lf: string;
  public mediaInfo: LegacyMedia;
  public lt: Date;
  public ext: string;
  public anim: boolean;
  public author: CommentAuthorBody;
  public size: number;
  public comments: DisqusComment[];
  public up: string[];
}

export class LegacyMedia {
  public providerName: string;
  public resolvedUrl: string;
  public thumbnailUrl: string;
  public disqusMediaType: string;
  public id: string;
  public title: string;
}

export class CommentVote {
  public upvotes: string[];
  public downvotes: string[];
}

export class CommentMessageBody {
  public raw: string;
  public formatted: string;
  public hash: string;
}

export class CommentAuthorBody {
  public userName: string;
  public displayName: string;
  public userId: string;
}
