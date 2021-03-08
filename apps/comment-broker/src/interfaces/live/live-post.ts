export interface Author {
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

export interface Post {
  post_link: string;
  message: string;
  messages: Messages;
  approved: boolean;
  parent_post: ParentPost;
  media: any[];
}

export interface LivePostBody {
  thread_link: string;
  sb: boolean;
  forum_url: string;
  author: Author;
  thread_id: string;
  date: Date;
  type_prev: string;
  type: string;
  id: string;
  post: Post;
}
