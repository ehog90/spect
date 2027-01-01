import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CommentDocument = Comment & Document;

export class CommentAuthorEntity {
  @Prop()
  username: string;

  @Prop()
  displayName: string;

  @Prop()
  userId: string;
}

export class CommentMessageEntity {
  @Prop()
  raw: string;

  @Prop()
  formatted: string;

  @Prop()
  hash: string;
}

export class CommentBodyEntity {
  @Prop()
  disqusId: string;

  @Prop()
  time: Date;

  @Prop({ type: CommentMessageEntity })
  message?: CommentMessageEntity;

  @Prop({ type: CommentAuthorEntity })
  author?: CommentAuthorEntity;
}

export class CommentThreadEntity {
  @Prop()
  threadId: string;

  @Prop()
  name: string;

  @Prop()
  link: string;

  @Prop()
  created?: Date;

  @Prop()
  slug?: string;
}

/** Media found in a comment that was not saved (yet). */
export class LegacyMediaEntity {
  /** Provider name. */
  @Prop()
  prN?: string;

  /** Resolved URL. */
  @Prop()
  rUrl?: string;

  /** Thumbnail URL. */
  @Prop()
  tUrl?: string;

  /** Disqus media type. */
  @Prop()
  dMt?: string;

  @Prop()
  id?: string;

  @Prop()
  title?: string;
}

/** A saved image of a comment (also the documents of `saved-media-comments`). */
export class SavedMediaEntity {
  @Prop()
  name: string;

  /** Path in the media store. */
  @Prop()
  p: string;

  /** Checksum. */
  @Prop()
  cks?: string;

  /** Version. */
  @Prop()
  v?: number;

  /** Last forum. */
  @Prop()
  lf?: string;

  @Prop({ type: LegacyMediaEntity })
  mediaInfo?: LegacyMediaEntity;

  /** Last time. */
  @Prop()
  lt?: Date;

  @Prop()
  ext?: string;

  @Prop()
  anim?: boolean;

  @Prop({ type: CommentAuthorEntity })
  author?: CommentAuthorEntity;

  @Prop()
  size?: number;

  /** Users who posted this image. */
  @Prop({ type: [String] })
  up?: string[];
}

export class CommentVotesEntity {
  @Prop({ type: [String] })
  up?: string[];

  @Prop({ type: [String] })
  down?: string[];
}

/** What the geocoder (Nominatim by default) answered for a place. */
@Schema({ _id: false })
export class GeocodedPlaceEntity {
  @Prop()
  lat: number;

  @Prop()
  lon: number;

  @Prop()
  address: string;

  /** OpenStreetMap type, for example city or residential. */
  @Prop({ type: String, default: null })
  type: string | null;
}

/** A place Claude found in the text of a comment. */
@Schema({ _id: false })
export class CommentPlaceEntity {
  /** Short name, as the comment writes it. */
  @Prop()
  label: string;

  /** What the geocoder was asked for: the query that found the place, or the first one when none did. */
  @Prop()
  query: string;

  /** ISO 3166-1 alpha-2, lower case. */
  @Prop({ type: String, default: null })
  countryCode: string | null;

  /** Suggested map zoom (3 country … 18 street). */
  @Prop()
  zoom: number;

  /** A vague area or direction, not a point. */
  @Prop()
  approximate: boolean;

  /** Null when the geocoder did not find the place. */
  @Prop({ type: GeocodedPlaceEntity, default: null })
  geocoded: GeocodedPlaceEntity | null;
}

/** The result of the geolocation step of spect-ai-pipeline. Also set when the comment names no place, so it is not analysed again. */
@Schema({ _id: false })
export class CommentGeoEntity {
  /** When the comment was analysed. */
  @Prop()
  at: Date;

  @Prop()
  model: string;

  @Prop({ type: [CommentPlaceEntity], default: [] })
  places: CommentPlaceEntity[];
}

@Schema({ collection: 'comments-all' })
export class Comment {
  @Prop()
  forum?: string;

  /** Parent comment ID. */
  @Prop()
  p?: string;

  @Prop({ type: CommentBodyEntity })
  comment: CommentBodyEntity;

  @Prop({ type: CommentThreadEntity })
  thread?: CommentThreadEntity;

  @Prop({ type: [LegacyMediaEntity] })
  nsMedia?: LegacyMediaEntity[];

  @Prop({ type: [SavedMediaEntity] })
  images?: SavedMediaEntity[];

  @Prop({ type: CommentVotesEntity })
  votes?: CommentVotesEntity;

  /** Only on the comments the geolocation step of spect-ai-pipeline analysed. */
  @Prop({ type: CommentGeoEntity })
  geo?: CommentGeoEntity;
}

export const CommentSchema = SchemaFactory.createForClass(Comment);

// Synced from the live disqus-finder-dotnet `comments-all` collection.
CommentSchema.index({ 'comment.disqusId': 1 }, { unique: true });
CommentSchema.index({ 'comment.author.userId': 1 });
CommentSchema.index({ 'comment.time': -1 });
CommentSchema.index({
  'thread.threadId': 1,
  p: 1,
  'comment.time': -1,
  'comment.disqusId': -1,
});
CommentSchema.index({ 'comment.author.userId': 1, 'comment.time': -1 });
CommentSchema.index({
  'comment.author.userId': 1,
  'comment.time': -1,
  'comment.disqusId': -1,
});

/** The comments with a geocoded place; the partial indexes below hold only these. */
const LOCATED = { 'geo.places.geocoded.lat': { $type: 'number' } };
CommentSchema.index(
  { 'comment.time': -1, forum: 1 },
  { name: 'geo_located_time_forum', partialFilterExpression: LOCATED },
);
CommentSchema.index(
  { 'comment.author.userId': 1, 'comment.time': -1, forum: 1 },
  { name: 'geo_located_user_time_forum', partialFilterExpression: LOCATED },
);
CommentSchema.index(
  { 'thread.threadId': 1, 'comment.time': -1 },
  { name: 'geo_located_thread_time', partialFilterExpression: LOCATED },
);

/** Comments mentioning the regor keywords: the same documents as `comments-all`, in their own collection. */
@Schema({ collection: 'regorings' })
export class Regoring extends Comment {}

export type RegoringDocument = Regoring & Document;

export const RegoringSchema = SchemaFactory.createForClass(Regoring);
