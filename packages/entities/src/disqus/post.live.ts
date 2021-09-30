export interface LiveAuthor {
  name: string;
  username: string;
  avatar: string;
  is_mod: boolean;
  id: string;
}

export interface Messages {
  raw: string;
  formatted: string;
}

export interface ParentPost {
  author_id: string;
  id: string;
}

export interface LiveMediaMetadata {
  create_method: string;
  thumbnail: string;
}

export interface LiveMedium {
  description: string;
  html: string;
  htmlHeight?: unknown;
  htmlWidth?: unknown;
  id: string;
  location: string;
  mediaType: string;
  metadata: LiveMediaMetadata;
  providerName: string;
  resolvedUrl: string;
  resolvedUrlRedirect: string;
  thumbnailHeight: number;
  thumbnailURL: string;
  thumbnailUrl: string;
  thumbnailWidth: number;
  title: string;
  type: string;
  url: string;
  urlRedirect: string;
}

export interface LivePost {
  post_link: string;
  message: string;
  messages: Messages;
  approved: boolean;
  parent_post: ParentPost;
  media: LiveMedium[];
}

export interface LivePostBody {
  thread_link: string;
  sb: boolean;
  forum_url: string;
  author: LiveAuthor;
  thread_id: string;
  date: Date;
  type_prev: string;
  type: string;
  id: string;
  post: LivePost;
}
