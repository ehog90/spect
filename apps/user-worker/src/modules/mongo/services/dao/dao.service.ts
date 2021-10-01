import { Injectable } from '@nestjs/common';
import { DisqusUser } from 'src/modules/disqus-fetcher/entities/user';
import { DisqusComment } from 'src/modules/redis-cache/entities/shared/comment';
import { createHash } from 'crypto';
import * as moment from 'moment';
import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { User, UserDocument } from '@ehog90/spect-entities/mongo';
import { UserStatus } from '@ehog90/spect-entities/user';
@Injectable()
export class DaoService {
  // #region Constructors (1)

  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  // #endregion Constructors (1)

  // #region Public Methods (6)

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

  public getOutdatedUsers() {
    return this.userModel.aggregate([
      {
        $match: {
          status: { $ne: 'DELETED' } as any,
          $or: [
            { updated: { $exists: false } },
            { updated: { $lte: moment().subtract(1, 'days').toDate() } },
          ],
        },
      },
    ]);
  }

  public async getUser(userId: string): Promise<User> {
    return await this.userModel.findOne({ userId }).lean();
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
