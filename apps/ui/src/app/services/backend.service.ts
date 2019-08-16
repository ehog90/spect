import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { maybe } from '@maybe/maybe';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { shareReplay } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import {
  IChronologyView,
  IComment,
  ICommentWithPastes,
  IFirebaseCheckingResult,
  IFirebaseEntity,
  IRecentActiveEntry,
  IThread,
  IUser,
  IUserActivity,
  IUserForumActivity,
  IWatchedForum,
  IWatchRule,
  IWatchRuleAndStat,
} from '../interfaces';
import { CommentsDataSource } from '../types';
import { ICachedUser, IEssentialData, IMedia } from './../interfaces';
import { ServerSentEventsService } from './server-sent-events.service';
import { TimezoneService } from './timezone.service';

declare const window: Window;

@Injectable()
export class BackendService {
  // #region Properties (3)

  private static routePrefix = environment.production
    ? ''
    : 'http://localhost:5003';

  private _essentialData: Observable<IEssentialData> | null;
  private _watchedForums: Observable<IWatchedForum[]> | null;

  // #endregion Properties (3)

  // #region Constructors (1)

  constructor(
    private http: HttpClient,
    private serverSentEvents: ServerSentEventsService,
    private timezoneService: TimezoneService,
    private toastr: ToastrService
  ) {}

  // #endregion Constructors (1)

  // #region Public Static Methods (1)

  public static getRoute(route: string) {
    return BackendService.routePrefix + route;
  }

  // #endregion Public Static Methods (1)

  // #region Public Methods (52)

  public activateWatchedForum(forumId: string): Observable<any> {
    this._watchedForums = null;
    this._essentialData = null;
    return this.http
      .put<any>(
        BackendService.getRoute(`/api/watched-forums/${forumId}/activation`),
        {}
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public addCustomNameToUser(
    userId: string,
    customName: string
  ): Observable<IUser> {
    return this.http
      .put<IUser>(
        BackendService.getRoute(`/api/users/${userId}/custom-name`),
        {},
        { params: { customName } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public addLabelToUser(userId: string, label: string): Observable<IUser> {
    return this.http
      .put<IUser>(
        BackendService.getRoute(`/api/users/${userId}/label`),
        {},
        { params: { label } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public addOrUpdateWatchRule(watchRule: IWatchRule): Observable<any> {
    return this.http
      .post<any>(BackendService.getRoute(`/api/watch-rules`), watchRule)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public blockUser(userId: string): Observable<IUser> {
    return this.http.put<IUser>(
      BackendService.getRoute(`/api/users/${userId}/block`),
      {}
    );
  }

  public deactivateWatchedForum(forumId: string): Observable<any> {
    this._watchedForums = null;
    this._essentialData = null;
    return this.http
      .delete<any>(
        BackendService.getRoute(`/api/watched-forums/${forumId}/activation`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteFirebaseRegistration(
    regId: string
  ): Observable<IFirebaseEntity> {
    return this.http
      .delete<IFirebaseEntity>(
        BackendService.getRoute(`/api/firebase-registration/${regId}`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteWatchRule(slug: string): Observable<any> {
    return this.http
      .delete<any>(BackendService.getRoute(`/api/watch-rules`), {
        params: { slug }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteWatchedForum(forumId: string): Observable<any> {
    this._watchedForums = null;
    this._essentialData = null;
    return this.http
      .delete<any>(BackendService.getRoute(`/api/watched-forums/${forumId}`))
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public downloadFiles(userId: string): void {
    window.open(
      BackendService.getRoute(
        (environment.production ? 'https://regospect.ehog.hu' : '') +
          `/api/comment-dump/user/${userId}`
      )
    );
  }

  public getAggregatedHeatmapForLabel(
    label: string
  ): Observable<IUserActivity> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    return this.http
      .get<IUserActivity>(
        BackendService.getRoute(`/api/heatmap/label/${label}`),
        { params: { ianaTimeZoneId } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getAllWatchedForums(): Observable<IWatchedForum[]> {
    if (!this._watchedForums) {
      this._watchedForums = this.http
        .get<IWatchedForum[]>(BackendService.getRoute(`/api/watched-forums`))
        .pipe(defaultHttpErrorHandlingToastr(this.toastr))
        .pipe(shareReplay(1));
    }
    return this._watchedForums;
  }

  public getBulkUserForumActivity(
    userIds: string[]
  ): Observable<IUserForumActivity[]> {
    return this.http
      .post<IUserForumActivity[]>(
        BackendService.getRoute(`/api/users/bulk-fetch-activities`),
        { userIds }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getBulkUserInfo(userIds: string[]): Observable<IUser[]> {
    return this.http
      .post<IUser[]>(BackendService.getRoute(`/api/users/bulk-find-users`), {
        userIds
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getBulkUserInfoAsync(userIds: string[]): Observable<IUser> {
    const searchParams = new URLSearchParams();
    userIds.forEach((u) => searchParams.append('u', u));
    return this.serverSentEvents.serverSendEventsFetch(
      BackendService.getRoute(
        `/api/users/bulk-find-users-sse?${searchParams.toString()}`
      )
    );
  }

  public getCommentsForLabelUsersAndHour(
    label: string,
    date: number,
    forumId?: string
  ): Observable<IComment[]> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    const params = { ianaTimeZoneId } as any;
    maybe(forumId).do((p) => (params.forumId = p));
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/heatmap/label/${label}/comments/${date}`),
        { params }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getCommentsForSavedMedia(mediaName: string): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/media/${mediaName}/comments`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getCommentsForUserAndHour(
    userId: string,
    date: number,
    forumId?: string
  ): Observable<IComment[]> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    const params = { ianaTimeZoneId } as any;
    maybe(forumId).do((p) => (params.forumId = p));
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/heatmap/user/${userId}/comments/${date}`),
        { params }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getCommentsForWatchRule(slug: string): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/saved-comments/watch-rule/${slug}`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getEssentialData(): Observable<IEssentialData> {
    if (!this._essentialData) {
      this._essentialData = this.http
        .get<IEssentialData>(BackendService.getRoute(`/api/essential/all`))
        .pipe(defaultHttpErrorHandlingToastr(this.toastr))
        .pipe(shareReplay(1));
    }
    return this._essentialData;
  }

  public getFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http
      .get<IFirebaseEntity>(
        BackendService.getRoute(`/api/firebase-registration/${regId}`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getForumOverallStatistics(
    hours: number = 24
  ): Observable<IWatchRuleAndStat> {
    return this.http
      .get<IWatchRuleAndStat>(
        BackendService.getRoute(`/api/forum-stats/overall`),
        { params: { hours: hours + '' } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getForumStatistics(
    slug: string,
    hours: number = 24
  ): Observable<IWatchRuleAndStat> {
    return this.http
      .get<IWatchRuleAndStat>(
        BackendService.getRoute(`/api/forum-stats/by-slug/${slug}`),
        { params: { hours: hours + '' } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getLastComments(seconds: number = 60): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(BackendService.getRoute(`/api/comments/recent`), {
        params: { seconds: seconds.toString() }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getLastRegorings(
    forumId: string,
    limit: number = 0,
    offset: number = 0
  ): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(
        BackendService.getRoute('/api/last-regorings'),
        forumId !== 'all'
          ? {
              params: {
                forumId,
                limit: limit.toString(),
                offset: offset.toString(),
                t: Date.now().toString()
              }
            }
          : {
              params: {
                limit: limit.toString(),
                offset: offset.toString(),
                t: Date.now().toString()
              }
            }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getPastes(): Observable<ICommentWithPastes[]> {
    return this.http
      .get<ICommentWithPastes[]>(BackendService.getRoute(`/api/pastes`), {})
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getProfilesUnderLabel(
    label: string,
    excludedUserId: string | null = null,
    includeHourlyStat = false,
    includeForumActivity = false,
    includeBenchmarkHistory = false
  ): Observable<IUser[]> {
    return this.http
      .get<IUser[]>(BackendService.getRoute(`/api/users/labels/${label}/`), {
        params: {
          excludedUserId,
          includeHourlyStat,
          includeForumActivity,
          includeBenchmarkHistory
        } as any
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getRecentActiveUsers(): Observable<IRecentActiveEntry[]> {
    return this.http
      .get<IRecentActiveEntry[]>(
        BackendService.getRoute(`/api/recent-active-users`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getSavedMediaByUserId(
    userId: string,
    limit: number,
    offset: number
  ): Observable<IMedia[]> {
    return this.http
      .get<IMedia[]>(
        BackendService.getRoute(`/api/media/v2/by-user/${userId}`),
        { params: { limit: limit.toString(), offset: offset.toString() } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getSavedMediaByUserIdSse(
    userId: string,
    limit: number,
    offset: number
  ): Observable<IMedia> {
    const searchParams = new URLSearchParams();
    searchParams.append('limit', limit.toString());
    searchParams.append('offset', offset.toString());
    return this.serverSentEvents.serverSendEventsFetch(
      BackendService.getRoute(
        `/api/media/v2/by-user-sse/${userId}?${searchParams.toString()}`
      )
    );
  }

  public getSavedMediaLastDay(
    limit: number,
    offset: number
  ): Observable<IMedia[]> {
    return this.http
      .get<IMedia[]>(BackendService.getRoute(`/api/media/v2/all/last-day`), {
        params: { limit: limit.toString(), offset: offset.toString() }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getSavedMediaLastDaySse(
    limit: number,
    offset: number
  ): Observable<IMedia> {
    const searchParams = new URLSearchParams();
    searchParams.append('limit', limit.toString());
    searchParams.append('offset', offset.toString());
    return this.serverSentEvents.serverSendEventsFetch(
      BackendService.getRoute(
        `/api/media/v2/all/last-day-sse?${searchParams.toString()}`
      )
    );
  }

  public getSavedMediaSrc(name: string, isThumb = true): string {
    return BackendService.getRoute(
      `/media/${isThumb ? 'thumbnails' : 'full-images'}/${name}`
    );
  }

  public getThreadCronology(threadId: string): Observable<IChronologyView> {
    return this.http
      .get<IChronologyView>(
        BackendService.getRoute(`/api/threads/chronology/${threadId}`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getUserActivityForHeatmap(userId: string): Observable<IUserActivity> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    return this.http
      .get<IUserActivity>(
        BackendService.getRoute(`/api/heatmap/user/${userId}`),
        { params: { ianaTimeZoneId } }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getUserData(
    userId: string,
    includeHourlyStat = false,
    includeForumActivity = false,
    includeBenchmarkHistory = false
  ): Observable<IUser> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    return this.http
      .get<IUser>(BackendService.getRoute(`/api/users/${userId}`), {
        params: {
          includeHourlyStat,
          includeForumActivity,
          includeBenchmarkHistory,
          ianaTimeZoneId
        } as any
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getWatchRules(): Observable<IWatchRule[]> {
    return this.http
      .get<IWatchRule[]>(BackendService.getRoute(`/api/watch-rules`), {})
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getWatchedUserComments(
    id: string,
    limit: number = 0,
    offset: number = 0
  ): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/watched-user-comments/${id}`),
        {
          params: {
            limit: limit + '',
            offset: offset + ''
          }
        }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getWatchedUsers(): Observable<IUser[]> {
    return this.http
      .get<IUser[]>(BackendService.getRoute(`/api/users/all-watched`))
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public putFirebaseRegistration(
    firebaseEntity: IFirebaseEntity
  ): Observable<IFirebaseEntity> {
    return this.http
      .put<any>(
        BackendService.getRoute(`/api/firebase-registration`),
        firebaseEntity
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public putWatchedForum(
    watchedForum: IWatchedForum
  ): Observable<IWatchedForum> {
    this._watchedForums = null;
    this._essentialData = null;
    return this.http
      .put<IWatchedForum>(
        BackendService.getRoute(`/api/watched-forums`),
        watchedForum
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public removeCustomNameFromUser(userId: string): Observable<IUser> {
    return this.http
      .delete<IUser>(
        BackendService.getRoute(`/api/users/${userId}/custom-name`)
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public removeLabelFromUser(userId: string): Observable<IUser> {
    return this.http
      .delete<IUser>(BackendService.getRoute(`/api/users/${userId}/label`))
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public searchComments(
    where: CommentsDataSource,
    searchString: string,
    from: Date | null = null,
    to: Date | null = null
  ): Observable<IComment[]> {
    const params: any = { searchString };
    if (from && to) {
      params.from = from.toDateString();
      params.to = to.toDateString();
    }
    return this.http
      .get<IComment[]>(
        BackendService.getRoute(`/api/comments/search/${where}`),
        {
          params
        }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public searchCommentsEventStream(
    where: CommentsDataSource,
    searchString: string,
    from: Date | null = null,
    to: Date | null = null
  ): Observable<IComment> {
    const searchParams = new URLSearchParams();
    maybe(searchString).do((ss) => searchParams.append('searchString', ss));
    maybe(from).do((f) => searchParams.append('from', f.toString()));
    maybe(to).do((t) => searchParams.append('from', t.toString()));
    return this.serverSentEvents.serverSendEventsFetch(
      BackendService.getRoute(
        `/api/comments/search-sse/${where}?${searchParams.toString()}`
      )
    );
  }

  public searchThread(searchString: string, limit = 10): Observable<IThread[]> {
    return this.http
      .get<IThread[]>(BackendService.getRoute(`/api/threads/search`), {
        params: { searchString, limit: limit.toString() }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public searchUser(keyword: string, limit = 100): Observable<IUser[]> {
    return this.http
      .get<IUser[]>(BackendService.getRoute('/api/users/search-users'), {
        params: {
          keyword,
          limit
        } as any
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public searchUserFromCache(
    keyword: string,
    limit = 100
  ): Observable<ICachedUser[]> {
    return this.http
      .get<ICachedUser[]>(
        BackendService.getRoute('/api/users/search-users-cache'),
        {
          params: {
            keyword,
            limit
          } as any
        }
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public touchFirebaseRegistration(
    regId: string
  ): Observable<IFirebaseCheckingResult> {
    return this.http
      .put<IFirebaseCheckingResult>(
        BackendService.getRoute(`/api/firebase-registration/${regId}`),
        {}
      )
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public unblockUser(userId: string): Observable<IUser> {
    return this.http.delete<IUser>(
      BackendService.getRoute(`/api/users/${userId}/unblock`),
      {}
    );
  }

  public unwatchUser(userId: string): Observable<IUser> {
    return this.http.delete<IUser>(
      BackendService.getRoute(`/api/users/${userId}/unwatch`)
    );
  }

  public watchUser(userId: string): Observable<IUser> {
    return this.http.put<IUser>(
      BackendService.getRoute(`/api/users/${userId}/watch`),
      {}
    );
  }

  // #endregion Public Methods (52)
}
