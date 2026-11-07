import { LivePostBody } from './post.live.js';
import { DisqusPost } from './post.rest.js';
import { DisqusThread } from './thread.rest.js';

export class DisqusComment {
  public forumId?: string;
  public parentCommentId?: string;
  public commentBody?: CommentBody;
  public threadBody?: ThreadBody;
  public unsavedMedia?: LegacyMedia[];
  public images?: CommentImage[];
  public votesData?: CommentVote;

  public static fromRestPost(post: DisqusPost): DisqusComment {
    const comment = new DisqusComment();
    comment.forumId = post.forum;
    comment.parentCommentId = post.parent;
    comment.threadBody;
    comment.commentBody = CommentBody.fromRestPost(post);
    comment.threadBody = ThreadBody.fromRestPost(post);
    comment.unsavedMedia = LegacyMedia.fromRestPost(post);
    comment.images = [];
    comment.votesData = CommentVote.fromRestPost(post);
    return comment;
  }

  public static fromLivePost(post: LivePostBody, forumId: string): DisqusComment {
    const comment = new DisqusComment();
    comment.forumId = forumId;
    comment.parentCommentId =
      post.post?.parent_post?.id == '0' ? undefined : post.post?.parent_post?.id;
    comment.commentBody = CommentBody.fromLivePost(post);
    comment.threadBody = ThreadBody.fromLivePost(post);
    comment.unsavedMedia = LegacyMedia.fromLivePost(post);
    comment.images = [];
    comment.votesData = CommentVote.fromLivePost(post);
    return comment;
  }
}

export class CommentBody {
  public disqusId?: string;
  public time?: Date;
  public message?: CommentMessageBody;
  public author?: CommentAuthorBody;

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
  public threadId?: string;
  public forumId?: string;
  public name?: string;
  public link?: string;
  public created?: Date;
  public slug?: string;

  public static fromRestPost(post: DisqusPost): ThreadBody {
    const body = new ThreadBody();
    body.threadId = post.thread;
    return body;
  }

  public static fromRestThread(thread: DisqusThread): ThreadBody {
    const body = new ThreadBody();
    body.threadId = thread.id;
    body.forumId = thread.forum;
    body.name = thread.clean_title;
    body.created = thread.createdAt;
    body.link = thread.link;
    body.slug = thread.slug;
    body.threadId = thread.id;
    return body;
  }

  public static fromLivePost(post: LivePostBody): ThreadBody {
    const body = new ThreadBody();
    body.threadId = post.thread_id;
    body.name = undefined;
    body.link = undefined;
    body.created = undefined;
    body.slug = undefined;
    return body;
  }
}

export class CommentImage {
  public name?: string;
  public lf?: string;
  public mediaInfo?: LegacyMedia;
  public lt?: Date;
  public ext?: string;
  public anim?: boolean;
  public author?: CommentAuthorBody;
  public size?: number;
  public comments?: DisqusComment[];
  public up?: string[];
}

export class LegacyMedia {
  public providerName?: string;
  public resolvedUrl?: string;
  public thumbnailUrl?: string;
  public disqusMediaType?: string;
  public id?: string;
  public title?: string;

  public static fromRestPost(post: DisqusPost): LegacyMedia[] {
    return post.media.map((m) => {
      const media = new LegacyMedia();
      media.providerName = m.providerName;
      media.resolvedUrl = m.resolvedUrl;
      media.thumbnailUrl = m.thumbnailUrl;
      media.disqusMediaType = m.mediaType;
      media.id = m.id;
      media.title = m.title;
      return media;
    });
  }

  public static fromLivePost(post: LivePostBody): LegacyMedia[] {
    return post.post.media.map((m) => {
      const media = new LegacyMedia();
      media.providerName = m.providerName;
      media.resolvedUrl = m.resolvedUrl;
      media.thumbnailUrl = m.thumbnailUrl;
      media.disqusMediaType = m.mediaType;
      media.id = m.id;
      media.title = m.title;
      return media;
    });
  }
}

export class CommentVote {
  public upvotes?: string[];
  public downvotes?: string[];

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static fromRestPost(_: DisqusPost): CommentVote {
    const vote = new CommentVote();
    vote.upvotes = [];
    vote.downvotes = [];
    return vote;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static fromLivePost(_: LivePostBody): CommentVote {
    const vote = new CommentVote();
    vote.upvotes = [];
    vote.downvotes = [];
    return vote;
  }
}

export class CommentMessageBody {
  public raw?: string;
  public formatted?: string;
  public hash?: string;

  public static fromRestPost(post: DisqusPost): CommentMessageBody {
    const body = new CommentMessageBody();
    body.raw = post.raw_message;
    body.formatted = post.message;
    body.hash = undefined;
    return body;
  }

  public static fromLivePost(post: LivePostBody): CommentMessageBody {
    const body = new CommentMessageBody();
    body.raw = post.post?.messages?.raw;
    body.formatted = post.post?.messages?.formatted;
    body.hash = undefined;
    return body;
  }
}

export class CommentAuthorBody {
  public userName?: string;
  public displayName?: string;
  public userId?: string;

  public static fromRestPost(post: DisqusPost): CommentAuthorBody {
    const body = new CommentAuthorBody();
    body.userName = post.author?.username;
    body.userId = post.author?.id;
    body.displayName = post.author?.name;
    return body;
  }

  public static fromLivePost(post: LivePostBody): CommentAuthorBody {
    const body = new CommentAuthorBody();
    body.userName = post.author?.username;
    body.userId = post.author?.id;
    body.displayName = post.author?.name;
    return body;
  }
}
