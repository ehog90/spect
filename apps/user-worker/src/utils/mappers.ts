import { ICachedUser } from 'src/entities';
import { IUserBasic } from 'src/entities.rest';
import { UserDataDocument } from 'src/modules/mongo/scheme/user-data.schema';

export function mapMongoDocumentToCachedUser(
  user: UserDataDocument,
): ICachedUser {
  return {
    b: user.blocked,
    un: user.names.u,
    dn: user.names.d,
    l: user.label,
    a: user.about,
    cn: user.cn,
    li: user.li,
    ls: user.lastSeen,
    jd: user.joinDate,
    s: user.status,
    u: user.updated,
    f: user.flagbot,
    bm: {
      d: user?.bm?.d,
      r: user?.bm?.r,
      l: user?.bm?.l,
      lc: user?.bm?.lc,
      pc: user?.bm?.pc,
    },
  };
}

export function mapCachedUserToRestResponse(
  userId: string,
  user: ICachedUser,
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
