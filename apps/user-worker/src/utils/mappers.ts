import { ICachedUser, IUserBasic, User } from '@ehog90/spect-entities';

import type { DisqusBlock } from '@spect-user-worker/types/user.type';
import {
  UserBenchmarkDto,
  UserResponseDto,
} from '../modules/user-manager/dto/user-moderation.dto';
import { UserSections } from '../modules/mongo/services/user-moderation-dao/user-moderation-dao.service';

// ICachedUser extended with the other names (`on`) and the Disqus block (`db`) of the user.
export type CachedUser = ICachedUser & {
  on?: string[];
  db?: DisqusBlock | null;
};

export function mapMongoDocumentToCachedUser(user: User): CachedUser {
  return {
    b: user.blocked,
    un: user.names.u,
    dn: user.names.d,
    l: user.label,
    a: user.about,
    cn: user.cn,
    on: user.otherNames,
    li: user.li,
    ls: user.lastSeen,
    jd: user.joinDate,
    s: user.status,
    u: user.updated,
    f: user.flagbot,
    db: user.disqusBlocked ?? null,
    bm: {
      d: user?.bm?.d,
      r: user?.bm?.r,
      l: user?.bm?.l,
      lc: user?.bm?.lc,
      pc: user?.bm?.pc,
    },
  };
}

function mapBenchmark(bm: User['bm']): UserBenchmarkDto {
  return {
    at: bm.d,
    reputation: bm.r,
    label: bm.l,
    likes: bm.lc,
    posts: bm.pc,
  };
}

export function mapUserToModerationResponse(
  user: User,
  sections: UserSections = {},
): UserResponseDto {
  const response: UserResponseDto = {
    userId: user.userId,
    names: { d: user.names?.d, u: user.names?.u },
    status: user.status,
    updated: user.updated,
    blocked: user.blocked ?? false,
    flagbot: user.flagbot ?? false,
    disqusBlocked: user.disqusBlocked ?? null,
    label: user.label,
    cn: user.cn,
    otherNames: user.otherNames,
    about: user.about,
    joinDate: user.joinDate,
    lastSeen: user.lastSeen,
    benchmark: user.bm ? mapBenchmark(user.bm) : null,
  };
  if (sections.includeHourlyStat) {
    response.hourlyStatistics = user.hs as object;
  }
  if (sections.includeForumActivity) {
    response.activityByForum = user.abf as object;
  }
  if (sections.includeBenchmarkHistory) {
    response.benchmarkHistory = (user.bh ?? []).map(mapBenchmark);
  }
  return response;
}

export function mapCachedUserToRestResponse(
  userId: string,
  user: CachedUser,
): IUserBasic {
  return {
    userId,
    blocked: user.b,
    lastKnownNames: {
      displayName: user.dn,
      userName: user.un,
    },
    label: user.l,
    customName: user.cn,
    about: user.a,
    joinDate: user.jd,
    lastSeen: user.ls,
    status: user.s,
    updated: user.u,
    flagbot: user.f,
    disqusBlocked: user.db ?? null,
    lifeIndex: user.li,
    benchmark: {
      at: user.bm.d,
      reputation: user.bm.r,
      label: user.bm.l,
      likes: user.bm.lc,
      posts: user.bm.pc,
    },
  };
}
