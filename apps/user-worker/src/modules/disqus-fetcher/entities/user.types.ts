import type { Avatar } from './shared/avatar.types';

export type DisqusUser = {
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
};

export type DisqusUserResponse = {
  code: number;
  response: DisqusUser;
};
