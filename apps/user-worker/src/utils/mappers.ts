import { ICachedUser } from 'src/entities';
import { IUserBasic } from 'src/entities.rest';
import { User } from 'src/modules/mongo/entities/users';

export function mapMongoDocumentToCachedUser(user: User): ICachedUser {
  return {
    b: user.blocked,
    un: user.userNames.userName,
    dn: user.userNames.displayName,
    l: user.label,
    a: user.about,
    cn: user.customName,
    li: user.lifeIndex,
    ls: user.lastSeen,
    jd: user.joinDate,
    s: user.status,
    u: user.updated,
    f: user.flagbot,
    bm: {
      d: user?.benchmark?.time,
      r: user?.benchmark?.reputation,
      l: user?.benchmark?.reeputationLabel,
      lc: user?.benchmark?.likes,
      pc: user?.benchmark?.posts,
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
