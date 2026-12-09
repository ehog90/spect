export type UserActivity = {
   userId: string;
   ianaTimeZoneId: string;
   allComments: number;
   dailyActivity: UserDailyActivity[];
   maxCommentCount: number;
   activeForums?: {
      forumId: string;
      commentsCount: number;
   }[];
};

export type UserDailyActivity = {
   date: string;
   dayOfWeek: number;
   hourlyComments: number[];
   hourlyCommentsByForum: {
      [key: string]: number;
   }[];
   allComments: number;
};

export type UserBenchmark = {
   at: Date | string;
   reputation?: number;
   label?: string;
   likes?: number;
   posts?: number;
};

export type UserName = {
   displayName: string;
   userName: string;
};

export type UserNameWithId = {
   userId: string;
   customName: string | null;
} & UserName;

// TODO: Extend this.

export type ActivityByForum = {
   count: number;
   lastActivity: Date | string;
   userName: string;
   displayName: string;
};

export type DisqusBlockType = 'SMALL' | 'MEDIUM' | 'LARGE' | 'MEGA';

export type DisqusBlock = {
   type: DisqusBlockType;
   since?: Date | string | null;
   /** Absent for the indefinite (MEGA) block. */
   until?: Date | string | null;
};

export type User = {
   activityByForum: { [key: string]: ActivityByForum[] };
   benchmarkHistory: UserBenchmark[];
   hourlyStatistics: UserActivity;
   userId: string;
   blocked: boolean;
   disqusBlocked?: DisqusBlock | null;
   lastKnownNames: UserName;
   label: null | string;
   customName: null | string;
   otherNames?: string[] | null;
   about: null | string;
   joinDate: Date | string;
   lastSeen: Date | string;
   status: 'DELETED' | 'ALIVE';
   updated: Date | string;
   benchmark: UserBenchmark;
   flagbot: boolean | null;
};

export type UserForumActivity = {
   userId: string;
   mostCommonForums: string[];
};

export type RecentUserActivity = {
   forumId: string;
   /** Most recently active first. */
   activity: { userId: string; lastTime: string; count: number }[];
};

/** Display name and avatar username per user id, as the interaction charts label their nodes. */
export type NameLookup = Record<string, { name: string; userName: string }>;
