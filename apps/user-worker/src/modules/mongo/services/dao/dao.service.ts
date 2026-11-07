import { DisqusComment } from '@ehog90/spect-entities';
import { User, UserDocument } from '@ehog90/spect-entities/mongo';
import { UserStatus } from '@ehog90/spect-entities/user';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import moment from 'moment';
import { Model } from 'mongoose';

import { DisqusUser } from '../../../disqus-fetcher/entities/user.types';
@Injectable()
export class DaoService implements OnModuleInit {
  // #region Properties (1)

  private readonly logger = new Logger(DaoService.name);

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  // #endregion Constructors (1)

  // #region Public Methods (7)

  // The schema declares no userId index, so every user lookup would scan the collection.
  public async onModuleInit(): Promise<void> {
    try {
      await this.userModel.collection.createIndex({ userId: 1 });
    } catch (error) {
      this.logger.warn(`Could not ensure index on users.userId: ${error}`);
    }
  }

  public getAllUsers() {
    return this.userModel.aggregate([]);
  }

  public getLastUpdatedUsers(hours = 1) {
    return this.userModel.aggregate([
      {
        $match: {
          lastSeen: { $gte: new Date(Date.now() - 1000 * 60 * 60 * hours) },
        },
      },
    ]);
  }

  public getOutdatedUsers(hours: number) {
    return this.userModel.aggregate([
      {
        $match: {
          status: { $ne: 'DELETED' } as any,
          $or: [
            { updated: { $exists: false } },
            { updated: { $lte: moment().subtract(hours, 'hours').toDate() } },
          ],
        },
      },
    ]);
  }

  // Excludes the large, ever-growing histogram, per-forum and benchmark-history fields.
  public async getUserSummary(userId: string): Promise<User> {
    return await this.userModel
      .findOne({ userId }, { hs: 0, abf: 0, bh: 0 })
      .lean<User>();
  }

  public async updateUserStatistics(comment: DisqusComment) {
    const userId = comment.commentBody.author.userId;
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

    await this.userModel.updateOne(
      { userId },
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
      await this.userModel.updateOne(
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
      await this.userModel.updateOne(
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

  // #endregion Public Methods (6)
}
