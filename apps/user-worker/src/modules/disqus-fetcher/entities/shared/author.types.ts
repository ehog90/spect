import type { Avatar } from './avatar.types';

export type Author = {
  name: string;
  username: string;
  avatar: Avatar;
  about: string;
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
};
