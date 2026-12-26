import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** Identity of a timed vote: one per (comment, voter), stored as the document `_id`. */
export class TimestampedVoteKey {
  /** Comment ID. */
  @Prop()
  c: string;

  /** Voter user ID. */
  @Prop()
  u: string;
}

/**
 * Current, timed vote state of one (comment, voter) pair, feeding the vote timeline. A cast (±1) upserts the
 * document with its ingestion time; a retraction deletes it. The embedded `votes` of the comment remain the source
 * of truth for aggregate counts.
 */
@Schema({ collection: 'votesWithTime', versionKey: false })
export class TimestampedVote {
  @Prop({ type: TimestampedVoteKey, _id: false })
  _id: TimestampedVoteKey;

  /** Forum of the voted comment. */
  @Prop()
  f: string;

  /** Thread of the voted comment. */
  @Prop()
  t: string;

  /** +1 (up) or -1 (down). */
  @Prop()
  v: number;

  /** Author of the voted comment (the recipient of the vote). */
  @Prop()
  r: string;

  /** UTC time the vote was ingested. */
  @Prop()
  ts: Date;
}

export type TimestampedVoteDocument = TimestampedVote & Document<TimestampedVoteKey>;

export const TimestampedVoteSchema = SchemaFactory.createForClass(TimestampedVote);

// Created by the .NET API: the timeline query is "forum == X (optional) AND ts >= cutoff".
TimestampedVoteSchema.index({ f: 1, ts: 1 });
// Per-thread votes for the thread's user activity.
TimestampedVoteSchema.index({ t: 1 });
