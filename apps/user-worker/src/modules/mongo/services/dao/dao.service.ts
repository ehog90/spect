import {
  DisqusComment,
  User,
  UserDocument,
  UserStatus,
} from '@ehog90/spect-entities';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import { Model, PipelineStage } from 'mongoose';

import { DisqusUser } from '../../../disqus-fetcher/entities/user.types';
import { instantToDate } from '../../../../utils/date-utils';

// Users seen within ACTIVE_USER_DAYS follow the requested interval; beyond DORMANT_USER_DAYS they are refreshed monthly.
const ACTIVE_USER_DAYS = 30;
const DORMANT_USER_DAYS = 180;
const MID_USER_REFRESH_DAYS = 7;
const DORMANT_USER_REFRESH_DAYS = 30;
// Leads with `updated` so every outdated-users tier gets a tight bound on it; userId makes the projection covered.
const OUTDATED_USERS_INDEX = {
  updated: 1,
  lastSeen: 1,
  status: 1,
  userId: 1,
} as const;
const utcDay = (ref: string) => ({
  $dateToString: { format: '%Y-%m-%d', date: ref },
});

@Injectable()
export class DaoService implements OnModuleInit {
  // #region Properties (1)

  private readonly logger = new Logger(DaoService.name);
  private outdatedUsersIndexReady = false;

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
      this.logger.warn(`⚠️ Could not ensure index on users.userId: ${error}`);
    }
    try {
      const startedAt = Date.now();
      this.logger.log(
        '🛠️ Ensuring the outdated users index (may take a while)...',
      );
      await this.userModel.collection.createIndex(OUTDATED_USERS_INDEX);
      this.outdatedUsersIndexReady = true;
      this.logger.log(
        `✅ Outdated users index ready in ${Date.now() - startedAt} ms, queries will use it as hint.`,
      );
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not ensure the outdated users index, queries run without hint: ${error}`,
      );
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

  // Dormant users are refreshed less often; no tier is refreshed more often than `hours`.
  // Returns an array so the caller never holds a long-lived cursor (MongoDB 4.4 times out after 10 min).
  public async getOutdatedUsers(
    hours: number,
    limit?: number,
  ): Promise<{ userId: string }[]> {
    const startedAt = Date.now();
    const pipeline: PipelineStage[] = [
      { $match: this.outdatedUsersMatch(hours) },
      { $project: { _id: 0, userId: 1 } },
    ];
    if (limit !== undefined) {
      pipeline.push({ $limit: limit });
    }
    const users = await this.userModel
      .aggregate(pipeline, this.outdatedUsersOptions())
      .exec();
    this.logger.log(
      `📋 Loaded ${users.length} outdated users in ${Date.now() - startedAt} ms.`,
    );
    return users;
  }

  public async countOutdatedUsers(hours: number): Promise<number> {
    const startedAt = Date.now();
    const [result] = await this.userModel.aggregate<{ count: number }>(
      [{ $match: this.outdatedUsersMatch(hours) }, { $count: 'count' }],
      this.outdatedUsersOptions(),
    );
    const count = result?.count ?? 0;
    this.logger.log(
      `🔢 Counted ${count} outdated users in ${Date.now() - startedAt} ms.`,
    );
    return count;
  }

  // The planner otherwise keeps picking the { updated: 1 } index, which needs a document fetch per match.
  private outdatedUsersOptions() {
    if (!this.outdatedUsersIndexReady) {
      this.logger.warn(
        '⚠️ Outdated users index is not ready, querying without hint.',
      );
      return {};
    }
    return { hint: OUTDATED_USERS_INDEX };
  }

  private outdatedUsersMatch(hours: number) {
    const now = Temporal.Now.instant();
    const staleSince = (intervalHours: number) => ({
      updated: {
        $lte: instantToDate(
          now.subtract({ hours: Math.max(hours, intervalHours) }),
        ),
      },
    });
    const activeSince = instantToDate(
      now.subtract({ hours: ACTIVE_USER_DAYS * 24 }),
    );
    const dormantSince = instantToDate(
      now.subtract({ hours: DORMANT_USER_DAYS * 24 }),
    );

    return {
      status: { $ne: 'DELETED' } as any,
      $or: [
        { $and: [{ lastSeen: { $gte: activeSince } }, staleSince(0)] },
        {
          $and: [
            { lastSeen: { $lt: activeSince, $gte: dormantSince } },
            staleSince(MID_USER_REFRESH_DAYS * 24),
          ],
        },
        {
          $and: [
            { lastSeen: { $lt: dormantSince } },
            staleSince(DORMANT_USER_REFRESH_DAYS * 24),
          ],
        },
      ],
    };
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
    const unixTimeMinutes =
      Temporal.Instant.fromEpochMilliseconds(commentTime.getTime()).round({
        smallestUnit: 'minute',
        roundingMode: 'floor',
      }).epochMilliseconds / 1000;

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

    // Epoch 0 marks a newly created stub as outdated, so the user is fetched from Disqus on the next refresh.
    await this.userModel.updateOne(
      { userId },
      {
        $set: set,
        $setOnInsert: { updated: new Date(0) },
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
          $setOnInsert: { lastSeen: new Date(0) },
        },
        { upsert: true },
      );
      await this.appendDailyBenchmark(userId, bm);
    } else {
      await this.userModel.updateOne(
        { userId },
        {
          $set: {
            status,
            updated,
          },
          $setOnInsert: { lastSeen: new Date(0) },
        },
        { upsert: true },
      );
    }
  }

  // Runs as one pipeline update, so the history is changed atomically even when replicas save at the same time.
  // Keeps only the latest entry per UTC day across the whole array, so older duplicate days are compacted on the next save.
  private async appendDailyBenchmark(userId: string, bm: { d: Date }) {
    const withNewEntry = {
      $concatArrays: [{ $ifNull: ['$bh', []] }, [{ $literal: bm }]],
    };
    await this.userModel.updateOne(
      { userId },
      [
        {
          $set: {
            bh: {
              $filter: {
                input: withNewEntry,
                as: 'entry',
                cond: {
                  $not: [
                    {
                      $anyElementTrue: [
                        {
                          $map: {
                            input: withNewEntry,
                            as: 'other',
                            in: {
                              $and: [
                                {
                                  $eq: [
                                    utcDay('$$other.d'),
                                    utcDay('$$entry.d'),
                                  ],
                                },
                                { $gt: ['$$other.d', '$$entry.d'] },
                              ],
                            },
                          },
                        },
                      ],
                    },
                  ],
                },
              },
            },
          },
        },
      ],
      { updatePipeline: true },
    );
  }

  // #endregion Public Methods (6)
}
