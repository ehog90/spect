import { LivePostBody } from '../live/live-post';
import { DisqusPost } from '../rest/post';

export class DisqusComment {
  public forum: string;
  public p?: string;
  public comment: CommentBody;
  public thread: ThreadBody;
  public nsMedia: LegacyMedia[];
  public images: CommentImage[];
  public votes: CommentVote;

  public static fromRestPost(post: DisqusPost): DisqusComment {
    const comment = new DisqusComment();
    comment.forum = post.forum;
    comment.p = post.parent;
    comment.thread;
    comment.comment = CommentBody.fromRestPost(post);
    comment.thread = ThreadBody.fromRestPost(post);
    comment.nsMedia = LegacyMedia.fromRestPost(post);
    comment.images = [];
    comment.votes = CommentVote.fromRestPost(post);
    return comment;
  }

  public static fromLivePost(
    post: LivePostBody,
    forumId: string,
  ): DisqusComment {
    const comment = new DisqusComment();
    comment.forum = forumId;
    comment.p =
      post.post?.parent_post?.id == '0' ? null : post.post?.parent_post?.id;
    comment.comment = CommentBody.fromLivePost(post);
    comment.thread = ThreadBody.fromLivePost(post);
    comment.nsMedia = LegacyMedia.fromLivePost(post);
    comment.images = [];
    comment.votes = CommentVote.fromLivePost(post);
    return comment;
  }
}

export class CommentBody {
  public disqusId: string;
  public time: Date;
  public message: CommentMessageBody;
  public author: CommentAuthorBody;

  public static fromRestPost(post: DisqusPost): CommentBody {
    const body = new CommentBody();
    body.disqusId = post.id;
    body.time = post.createdAt;
    body.message = CommentMessageBody.fromRestPost(post);
    body.author = CommentAuthorBody.fromRestPost(post);
    return body;
  }

  public static fromLivePost(post: LivePostBody): CommentBody {
    const body = new CommentBody();
    body.disqusId = post.id;
    body.time = post.date;
    body.message = CommentMessageBody.fromLivePost(post);
    body.author = CommentAuthorBody.fromLivePost(post);
    return body;
  }
}

export class ThreadBody {
  public threadId: string;
  public name: string;
  public link: string;
  public created: Date;
  public slug: string;

  public static fromRestPost(post: DisqusPost): ThreadBody {
    const body = new ThreadBody();
    body.threadId = post.thread;
    return body;
  }

  public static fromLivePost(post: LivePostBody): ThreadBody {
    const body = new ThreadBody();
    body.threadId = post.thread_id;
    body.name = null;
    body.link = null;
    body.created = null;
    body.slug = null;
    return body;
  }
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
  public prN: string;
  public rUrl: string;
  public tUrl: string;
  public dMt: string;
  public id: string;
  public title: string;

  public static fromRestPost(post: DisqusPost): LegacyMedia[] {
    return post.media.map((m) => {
      const media = new LegacyMedia();
      media.prN = m.providerName;
      media.rUrl = m.resolvedUrl;
      media.tUrl = m.thumbnailUrl;
      media.dMt = m.mediaType;
      media.id = m.id;
      media.title = m.title;
      return media;
    });
  }

  public static fromLivePost(post: LivePostBody): LegacyMedia[] {
    return post.post.media.map((m) => {
      const media = new LegacyMedia();
      media.prN = m.providerName;
      media.rUrl = m.resolvedUrl;
      media.tUrl = m.thumbnailUrl;
      media.dMt = m.mediaType;
      media.id = m.id;
      media.title = m.title;
      return media;
    });
  }
}

export class CommentVote {
  public up: string[];
  public down: string[];

  public static fromRestPost(_: DisqusPost): CommentVote {
    const vote = new CommentVote();
    vote.up = [];
    vote.down = [];
    return vote;
  }

  public static fromLivePost(_: LivePostBody): CommentVote {
    const vote = new CommentVote();
    vote.up = [];
    vote.down = [];
    return vote;
  }
}

export class CommentMessageBody {
  public raw: string;
  public formatted: string;
  public hash: string;

  public static fromRestPost(post: DisqusPost): CommentMessageBody {
    const body = new CommentMessageBody();
    body.raw = post.raw_message;
    body.formatted = post.message;
    body.hash = null;
    return body;
  }

  public static fromLivePost(post: LivePostBody): CommentMessageBody {
    const body = new CommentMessageBody();
    body.raw = post.post?.messages?.raw;
    body.formatted = post.post?.messages?.formatted;
    body.hash = null;
    return body;
  }
}

export class CommentAuthorBody {
  public username: string;
  public displayName: string;
  public userId: string;

  public static fromRestPost(post: DisqusPost): CommentAuthorBody {
    const body = new CommentAuthorBody();
    body.username = post.author?.username;
    body.userId = post.author?.id;
    body.displayName = post.author?.name;
    return body;
  }

  public static fromLivePost(post: LivePostBody): CommentAuthorBody {
    const body = new CommentAuthorBody();
    body.username = post.author?.username;
    body.userId = post.author?.id;
    body.displayName = post.author?.name;
    return body;
  }
}
