import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DisqusUser } from 'src/modules/disqus-fetcher/entities/user';
import { DisqusComment } from 'src/modules/redis-cache/entities/shared/comment';
import {
  Cursor,
  getMongoRepository,
  MongoRepository,
  Repository,
} from 'typeorm';
import { User } from '../../entities/users';
import { createHash } from 'crypto';
import * as moment from 'moment';

@Injectable()
export class DaoService {
  // #region Properties (1)

  private readonly usersMongoRepository: MongoRepository<User>;

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {
    this.usersMongoRepository = getMongoRepository(User);
  }

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public getAllUsersCursored(): Cursor<User> {
    return this.usersMongoRepository.createEntityCursor({});
  }

  public getLastUpdatedUsersCursored(hours = 1): Cursor<User> {
    return this.usersMongoRepository.createEntityCursor({
      lastSeen: { $gte: new Date(Date.now() - 1000 * 60 * 60 * hours) },
    });
  }

  public async getUser(userId: string): Promise<User> {
    return await this.usersRepository.findOne({ userId });
  }

  public async updateUserStatistics(comment: DisqusComment) {
    const { displayName, userName } = comment.commentBody.author;
    const commentTime = new Date(comment.commentBody.time);
    const unixTimeMinutes = moment(commentTime)
      .seconds(0)
      .milliseconds(0)
      .unix();

    const names = {
      d: displayName,
      u: userName,
    };
    const hashedName = createHash('md5')
      .setEncoding('utf8')
      .update(`_${userName}_${displayName}_`)
      .digest('hex');
    const basePathForNames = `abf.${comment.forumId}.${hashedName}`;
    const set = {
      names,
      lastSeen: commentTime,
    };
    set[`${basePathForNames}.d`] = displayName;
    set[`${basePathForNames}.u`] = userName;
    set[`${basePathForNames}.la`] = commentTime;

    const inc = {};

    inc[`hs.${unixTimeMinutes}.${comment.forumId}`] = 1;
    inc[`hs.${unixTimeMinutes}._all`] = 1;
    inc[`${basePathForNames}.c`] = 1;

    await this.usersMongoRepository.updateOne(
      { userId: comment.commentBody.author.userId },
      {
        $set: set,
        $inc: inc,
        $addToSet: {
          kw: { $each: [displayName, userName] },
        },
      },
      { upsert: true },
    );
  }

  public async upsertUser(
    userId: string,
    status: UserStatus,
    disqusUser: DisqusUser,
  ) {
    const updated = new Date();
    if (disqusUser != null) {
      const about = disqusUser.about;
      const joinDate = new Date(disqusUser.joinedAt);
      const bm = {
        d: updated,
        r: disqusUser.reputation,
        l: disqusUser.reputationLabel,
        lc: disqusUser.numLikesReceived,
        pc: disqusUser.numPosts,
      };
      await this.usersMongoRepository.updateOne(
        { userId },
        {
          $set: {
            status,
            updated,
            bm,
            about,
            joinDate,
            names: {
              d: disqusUser.name,
              u: disqusUser.username,
            },
          },
          $addToSet: { kw: { $each: [disqusUser.username, disqusUser.name] } },
          $push: { bh: bm },
        },
        { upsert: true },
      );
    } else {
      await this.usersMongoRepository.updateOne(
        { userId },
        {
          $set: {
            status,
            updated,
          },
        },
        { upsert: true },
      );
    }
  }

  public getOutdatedUsersCursored(): Cursor<User> {
    return this.usersMongoRepository.createEntityCursor({
      status: { $ne: 'DELETED' } as any,
      $or: [
        { updated: { $exists: false } },
        { updated: { $lte: moment().subtract(1, 'days').toDate() } },
      ],
    });
  }

  // #endregion Public Methods (3)
}
