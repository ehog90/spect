export interface Cursor {
  prev?: any;
  hasNext: boolean;
  next: string;
  hasPrev: boolean;
  total?: any;
  id: string;
  more: boolean;
}

export interface Small {
  permalink: string;
  cache: string;
}

export interface Large {
  permalink: string;
  cache: string;
}

export interface Avatar {
  small: Small;
  isCustom: boolean;
  permalink: string;
  cache: string;
  large: Large;
}

export interface Author {
  username: string;
  about: string;
  name: string;
  disable3rdPartyTrackers: boolean;
  isPowerContributor: boolean;
  joinedAt: Date;
  profileUrl: string;
  url: string;
  location: string;
  isPrivate: boolean;
  signedUrl: string;
  isPrimary: boolean;
  isAnonymous: boolean;
  id: string;
  avatar: Avatar;
}

export interface Metadata {
  create_method: string;
  thumbnail: string;
}

export interface Medium {
  providerName: string;
  resolvedUrl: string;
  thumbnailUrl: string;
  htmlHeight?: number;
  id: number;
  thumbnailWidth: number;
  title: string;
  htmlWidth?: number;
  mediaType: string;
  html: string;
  location: string;
  type: string;
  metadata: Metadata;
  urlRedirect: string;
  description: string;
  post: string;
  thumbnailURL: string;
  thread: string;
  forum: string;
  url: string;
  resolvedUrlRedirect: string;
  thumbnailHeight: number;
}

export interface DisqusPost {
  editableUntil: Date;
  dislikes: number;
  thread: string;
  numReports: number;
  likes: number;
  message: string;
  id: string;
  createdAt: Date;
  author: Author;
  media: Medium[];
  isSpam: boolean;
  isDeletedByAuthor: boolean;
  isHighlighted: boolean;
  parent?: number;
  isApproved: boolean;
  isDeleted: boolean;
  isFlagged: boolean;
  raw_message: string;
  isAtFlagLimit: boolean;
  canVote: boolean;
  forum: string;
  points: number;
  moderationLabels: string[];
  isEdited: boolean;
  sb: boolean;
}

export interface DisqusPostResponse {
  cursor: Cursor;
  code: number;
  response: DisqusPost[];
}
