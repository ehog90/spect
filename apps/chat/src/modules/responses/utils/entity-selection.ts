import { dotnetJson } from '../../../common/utils/dotnet-json';
import {
  type BackfillChoiceBlock,
  type CommentSearchBlock,
  type DisqusBlockChoiceBlock,
  type ForumActivityBlock,
  type HeatmapBlock,
  MAX_MAP_MARKERS,
  type MapBlock,
  type MapMarker,
  type RegoringSearchBlock,
  type SlidingWordCloudBlock,
  type UserImagesBlock,
  type UserVoteBalanceBlock,
  type UserVotesBlock,
  type UserVotesReceivedBlock,
  type WordCloudBlock,
} from '../dto/chat-response.dto';

/** A user choice as Claude gave it in `show_results`: the name and the candidate user IDs, not yet loaded. */
export type UserChoiceRequest = { query: string; userIds: string[] };

const sameIds = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** Two searches with the same parameters (the .NET `SameQuery`). */
export const sameQuery = (
  a: CommentSearchBlock,
  b: CommentSearchBlock,
): boolean =>
  a.limit === b.limit &&
  sameIds(a.userIds, b.userIds) &&
  sameIds(a.forumIds, b.forumIds) &&
  dotnetJson(a.query) === dotnetJson(b.query);

/** .NET `Math.Round(value, 4)`: banker's rounding at 4 decimals. */
const round4 = (value: number): number => {
  const scaled = value * 10_000;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  const rounded =
    diff > 0.5
      ? floor + 1
      : diff < 0.5
        ? floor
        : floor % 2 === 0
          ? floor
          : floor + 1;
  return rounded / 10_000;
};

type Geocoded = {
  lat: number;
  lon: number;
  commentId: string | null;
  userId: string | null;
  address: string | null;
};

/** The entities Claude chose to attach to its answer with the `show_results` tool, and the blocks of the turn. */
export class EntitySelection {
  readonly userIds: string[] = [];
  readonly commentIds: string[] = [];
  readonly threadIds: string[] = [];
  readonly cadreSheetUserIds: string[] = [];
  readonly wordClouds: WordCloudBlock[] = [];
  readonly slidingWordClouds: SlidingWordCloudBlock[] = [];
  readonly userImages: UserImagesBlock[] = [];
  readonly heatmaps: HeatmapBlock[] = [];
  readonly commentSearches: CommentSearchBlock[] = [];
  readonly forumActivities: ForumActivityBlock[] = [];
  readonly regoringSearches: RegoringSearchBlock[] = [];
  readonly backfillChoices: BackfillChoiceBlock[] = [];
  readonly disqusBlockChoices: DisqusBlockChoiceBlock[] = [];
  readonly userVotes: UserVotesBlock[] = [];
  readonly userVotesReceived: UserVotesReceivedBlock[] = [];
  readonly userChoices: UserChoiceRequest[] = [];
  readonly userVoteBalances: UserVoteBalanceBlock[] = [];
  private readonly mapMarkers: MapMarker[] = [];
  private readonly geocoded: Geocoded[] = [];

  add(
    userIds: string[],
    commentIds: string[],
    threadIds: string[],
    cadreSheetUserIds: string[],
  ): void {
    addDistinct(this.userIds, userIds);
    addDistinct(this.commentIds, commentIds);
    addDistinct(this.threadIds, threadIds);
    addDistinct(this.cadreSheetUserIds, cadreSheetUserIds);
  }

  /** Word clouds the client builds itself, one per user (a later request for a user replaces the earlier). */
  addWordClouds(wordClouds: WordCloudBlock[]): void {
    for (const wordCloud of wordClouds) {
      replace(
        this.wordClouds,
        (existing) => existing.userId === wordCloud.userId,
        wordCloud,
      );
    }
  }

  addSlidingWordClouds(wordClouds: SlidingWordCloudBlock[]): void {
    for (const wordCloud of wordClouds) {
      replace(
        this.slidingWordClouds,
        (existing) => existing.userId === wordCloud.userId,
        wordCloud,
      );
    }
  }

  addUserImages(userImages: UserImagesBlock[]): void {
    for (const block of userImages) {
      replace(
        this.userImages,
        (existing) => existing.userId === block.userId,
        block,
      );
    }
  }

  /** Heatmaps the client loads itself, each user or label once. */
  addHeatmaps(heatmaps: HeatmapBlock[]): void {
    for (const heatmap of heatmaps) {
      if (
        !this.heatmaps.some(
          (existing) =>
            existing.userId === heatmap.userId &&
            existing.label === heatmap.label,
        )
      ) {
        this.heatmaps.push(heatmap);
      }
    }
  }

  /** Comment searches the client runs itself, each query once, at most 10. */
  addCommentSearch(search: CommentSearchBlock): void {
    if (
      this.commentSearches.length < 10 &&
      !this.commentSearches.some((existing) => sameQuery(search, existing))
    ) {
      this.commentSearches.push(search);
    }
  }

  addForumActivities(activities: ForumActivityBlock[]): void {
    for (const activity of activities) {
      replace(
        this.forumActivities,
        (existing) => existing.forumId === activity.forumId,
        activity,
      );
    }
  }

  addRegoringSearch(search: RegoringSearchBlock): void {
    if (
      this.regoringSearches.length < 10 &&
      !this.regoringSearches.some((existing) => sameQuery(search, existing))
    ) {
      this.regoringSearches.push(search);
    }
  }

  /** The backfill choice the client asks the user about; at most one (a later request replaces it). */
  setBackfillChoice(choice: BackfillChoiceBlock | null): void {
    if (choice) {
      this.backfillChoices.splice(0, this.backfillChoices.length, choice);
    }
  }

  setDisqusBlockChoice(choice: DisqusBlockChoiceBlock | null): void {
    if (choice) {
      this.disqusBlockChoices.splice(0, this.disqusBlockChoices.length, choice);
    }
  }

  /** Remembers a place the geocoder found, with the comment and author Claude named for it. */
  recordGeocode(
    lat: number,
    lon: number,
    commentId: string | null,
    userId: string | null,
    address: string | null,
  ) {
    this.geocoded.push({
      lat: round4(lat),
      lon: round4(lon),
      commentId,
      userId,
      address,
    });
  }

  /**
   * Fills what a marker lacks (comment, author, address) from the geocoding call that found its coordinates, so
   * Claude does not have to repeat it in `show_results`, and it is kept when it forgets it.
   */
  completeMarker(marker: MapMarker): MapMarker {
    const lat = round4(marker.lat);
    const lon = round4(marker.lon);
    const source = this.geocoded.findLast(
      (g) =>
        g.lat === lat &&
        g.lon === lon &&
        (marker.commentId === null ||
          g.commentId === null ||
          g.commentId === marker.commentId),
    );
    return source
      ? {
          ...marker,
          commentId: marker.commentId ?? source.commentId,
          userId: marker.userId ?? source.userId,
          address: marker.address ?? source.address,
        }
      : marker;
  }

  /** Comment IDs of the map markers; these comments are not attached to the answer. */
  get mapCommentIds(): Set<string> {
    return new Set(
      this.mapMarkers
        .map((marker) => marker.commentId)
        .filter((id): id is string => id !== null),
    );
  }

  /** The map the client draws: one block with all markers of the turn, or none. */
  get maps(): MapBlock[] {
    return this.mapMarkers.length === 0
      ? []
      : [{ markers: [...this.mapMarkers] }];
  }

  addMapMarkers(markers: MapMarker[]): void {
    for (const marker of markers) {
      removeAll(
        this.mapMarkers,
        (existing) =>
          existing.lat === marker.lat &&
          existing.lon === marker.lon &&
          existing.commentId === marker.commentId,
      );
      if (this.mapMarkers.length < MAX_MAP_MARKERS) {
        this.mapMarkers.push(marker);
      }
    }
  }

  /** Vote blocks the client loads itself, one per user and vote filter (a later call replaces the earlier). */
  addUserVotes(votes: UserVotesBlock): void {
    replace(
      this.userVotes,
      (e) => e.userId === votes.userId && e.vote === votes.vote,
      votes,
    );
  }

  addUserVotesReceived(votes: UserVotesReceivedBlock): void {
    replace(
      this.userVotesReceived,
      (e) => e.userId === votes.userId && e.vote === votes.vote,
      votes,
    );
  }

  addUserVoteBalance(balance: UserVoteBalanceBlock): void {
    replace(
      this.userVoteBalances,
      (e) => e.userId === balance.userId && e.vote === balance.vote,
      balance,
    );
  }

  /** User choices Claude asked for, one per name (a later one for the same name replaces the earlier). */
  addUserChoices(choices: UserChoiceRequest[]): void {
    for (const choice of choices) {
      replace(
        this.userChoices,
        (e) => equalsIgnoreCase(e.query, choice.query),
        choice,
      );
    }
  }
}

// OrdinalIgnoreCase compares upper-cased characters.
const equalsIgnoreCase = (a: string, b: string): boolean =>
  a.length === b.length && a.toUpperCase() === b.toUpperCase();

const removeAll = <T>(list: T[], predicate: (item: T) => boolean): void => {
  for (let i = list.length - 1; i >= 0; i--) {
    if (predicate(list[i])) {
      list.splice(i, 1);
    }
  }
};

/** `RemoveAll` then `Add`: the new item goes to the end. */
const replace = <T>(
  list: T[],
  predicate: (item: T) => boolean,
  item: T,
): void => {
  removeAll(list, predicate);
  list.push(item);
};

const addDistinct = (target: string[], values: string[]): void => {
  for (const value of values.map((v) => v.trim()).filter((v) => v.length > 0)) {
    if (!target.includes(value)) {
      target.push(value);
    }
  }
};
