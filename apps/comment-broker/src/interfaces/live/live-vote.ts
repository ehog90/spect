export interface Post {
  post_link: string;
}

export interface Vote {
  vote: number;
  recipient_user_id: string;
  vote_prev: number;
  voter_id: string;
  recipient_post_id: string;
  post: Post;
}

export interface Large {
  cache: string;
  permalink: string;
}

export interface Small {
  cache: string;
  permalink: string;
}

export interface Avatar {
  cache: string;
  isCustom: boolean;
  large: Large;
  permalink: string;
  small: Small;
}

export interface Voter {
  about: string;
  avatar: Avatar;
  disable3rdPartyTrackers: boolean;
  id: string;
  isAnonymous: boolean;
  isPowerContributor: boolean;
  isPrimary: boolean;
  isPrivate: boolean;
  joinedAt: Date;
  location: string;
  name: string;
  profileUrl: string;
  signedUrl: string;
  url: string;
  username: string;
}

export interface LiveVoteBody {
  thread_link: string;
  forum_url: string;
  thread_id: string;
  date: Date;
  id: string;
  vote: Vote;
  voter: Voter;
}
