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

export interface DisqusUser {
  disable3rdPartyTrackers: boolean;
  isPowerContributor: boolean;
  isPrimary: boolean;
  id: string;
  numFollowers: number;
  rep: number;
  numFollowing: number;
  numPosts: number;
  location: string;
  isPrivate: boolean;
  joinedAt: Date;
  username: string;
  numLikesReceived: number;
  reputationLabel: string;
  about: string;
  name: string;
  url: string;
  numForumsFollowing: number;
  profileUrl: string;
  reputation: number;
  avatar: Avatar;
  signedUrl: string;
  isAnonymous: boolean;
}

export interface DisqusUserResponse {
  code: number;
  response: DisqusUser;
}
