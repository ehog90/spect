import { User, UserBlockType, UserDocument } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import type {
  DisqusBlock,
  UserDisqusBlock,
} from '@spect-user-worker/types/user.type';

export type UserSections = {
  includeHourlyStat?: boolean;
  includeForumActivity?: boolean;
  includeBenchmarkHistory?: boolean;
};

// Large stored sections (hs, abf, bh) are excluded unless a caller asks for them.
function projectionFor(sections: UserSections = {}) {
  const projection: Record<string, 0> = {};
  if (!sections.includeHourlyStat) {
    projection.hs = 0;
  }
  if (!sections.includeForumActivity) {
    projection.abf = 0;
  }
  if (!sections.includeBenchmarkHistory) {
    projection.bh = 0;
  }
  return projection;
}

@Injectable()
export class UserModerationDaoService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  public setLabel(userId: string, label: string): Promise<User | null> {
    return this.updateAndRead(userId, { $set: { label: label.toLowerCase() } });
  }

  public clearLabel(userId: string): Promise<User | null> {
    return this.updateAndRead(userId, { $unset: { label: '' } });
  }

  public setCustomName(
    userId: string,
    customName: string,
  ): Promise<User | null> {
    return this.updateAndRead(userId, { $set: { cn: customName } });
  }

  public clearCustomName(userId: string): Promise<User | null> {
    return this.updateAndRead(userId, { $unset: { cn: '' } });
  }

  // Case-insensitive de-dupe: the filter only matches when no existing name equals it ignoring case.
  public addOtherName(userId: string, otherName: string): Promise<User | null> {
    return this.updateAndRead(
      userId,
      { $push: { otherNames: otherName } },
      { otherNames: { $not: exactCaseInsensitive(otherName) } },
    );
  }

  // Removes every stored variant that equals the name ignoring case.
  public removeOtherName(
    userId: string,
    otherName: string,
  ): Promise<User | null> {
    return this.updateAndRead(userId, {
      $pull: { otherNames: exactCaseInsensitive(otherName) },
    });
  }

  public setBlocked(userId: string, blocked: boolean): Promise<User | null> {
    return this.updateAndRead(userId, { $set: { blocked } });
  }

  public setFlagbot(userId: string, flagbot: boolean): Promise<User | null> {
    return this.updateAndRead(userId, { $set: { flagbot } });
  }

  // Replaces any existing Disqus block, so re-blocking restarts the period.
  public setDisqusBlock(
    userId: string,
    block: DisqusBlock,
  ): Promise<User | null> {
    return this.updateAndRead(userId, { $set: { disqusBlocked: block } });
  }

  public clearDisqusBlock(userId: string): Promise<User | null> {
    return this.updateAndRead(userId, { $unset: { disqusBlocked: '' } });
  }

  // Atomic: clears the block only while it is still expired at `now`. Returns null when nothing was cleared
  // (already unblocked, re-blocked with a later expiry, or turned into MEGA), so concurrent callers can't double-unblock.
  public clearExpiredDisqusBlock(
    userId: string,
    now: Date,
  ): Promise<User | null> {
    return this.userModel
      .findOneAndUpdate(
        { userId, 'disqusBlocked.until': { $ne: null, $lte: now } },
        { $unset: { disqusBlocked: '' } },
        { returnDocument: 'after', projection: projectionFor(), upsert: false },
      )
      .lean<User>();
  }

  public async findDisqusBlock(
    userId: string,
  ): Promise<UserDisqusBlock | null> {
    const doc = await this.userModel
      .findOne({ userId }, { userId: 1, disqusBlocked: 1, _id: 0 })
      .lean<{ userId: string; disqusBlocked?: DisqusBlock | null }>();
    return doc?.disqusBlocked
      ? { userId: doc.userId, disqusBlocked: doc.disqusBlocked }
      : null;
  }

  public findDisqusBlockedUsers(
    type?: UserBlockType,
  ): Promise<UserDisqusBlock[]> {
    return this.userModel
      .find(
        { 'disqusBlocked.type': type ?? { $exists: true } },
        { userId: 1, disqusBlocked: 1, _id: 0 },
      )
      .sort({ 'disqusBlocked.since': -1 })
      .lean<UserDisqusBlock[]>();
  }

  // Every block that will expire (MEGA has no expiry), for re-seeding the Redis expiry schedule.
  public findExpiringDisqusBlocks(): Promise<UserDisqusBlock[]> {
    return this.userModel
      .find(
        { 'disqusBlocked.until': { $ne: null } },
        { userId: 1, disqusBlocked: 1, _id: 0 },
      )
      .lean<UserDisqusBlock[]>();
  }

  // Labels are stored lower-case, so the lookup lower-cases the input too.
  public findByLabel(
    label: string,
    sections: UserSections = {},
  ): Promise<User[]> {
    return this.userModel
      .find({ label: label.toLowerCase() }, projectionFor(sections))
      .lean<User[]>();
  }

  public async findFlagbottedUserIds(): Promise<string[]> {
    const docs = await this.userModel
      .find({ flagbot: true }, { userId: 1, _id: 0 })
      .lean<{ userId: string }[]>();
    return docs.map((doc) => doc.userId);
  }

  // Not atomic: the update and the re-read are two round trips.
  private async updateAndRead(
    userId: string,
    update: Record<string, unknown>,
    extraFilter: Record<string, unknown> = {},
  ): Promise<User | null> {
    await this.userModel.updateOne({ userId, ...extraFilter }, update, {
      upsert: false,
    });
    return this.userModel.findOne({ userId }, projectionFor()).lean<User>();
  }
}

function exactCaseInsensitive(value: string): RegExp {
  return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}
