export interface DisqusThread {
  feed: string;
  dislikes: number;
  likes: number;
  message: string;
  ratingsEnabled: boolean;
  isSpam: boolean;
  isDeleted: boolean;
  category: string;
  adsDisabled: boolean;
  author: string;
  userScore: number;
  id: string;
  signedLink: string;
  createdAt: Date;
  hasStreaming: boolean;
  raw_message: string;
  isClosed: boolean;
  link: string;
  slug: string;
  forum: string;
  identifiers: string[];
  posts: number;
  userSubscription: boolean;
  validateAllPosts: boolean;
  title: string;
  highlightedPost?: unknown;
}
