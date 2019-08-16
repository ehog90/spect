import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defaultHttpErrorHandlingToastr } from '@rx/toastr-http-error-handler';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  IChronologyView,
  IComment,
  IFirebaseCheckingResult,
  IFirebaseEntity,
  IThread,
  IUserActivity,
  IUserForumActivity,
  IWatchedForum,
  IWatchRule,
  IWatchRuleAndStat,
} from '../interfaces';
import { IMedia } from './../interfaces';
import { EssentialDataService } from './data/essential-data.service';
import { ServerSentEventsService } from './server-sent-events.service';
import { TimezoneService } from './timezone.service';

declare const window: Window;

@Injectable()
export class BackendService {
  // #region Constructors (1)

  constructor(
    private http: HttpClient,
    private serverSentEvents: ServerSentEventsService,
    private timezoneService: TimezoneService,
    private essentialDataService: EssentialDataService,
    private toastr: ToastrService
  ) {}

  // #endregion Constructors (1)

  // #region Public Methods (25)

  public activateWatchedForum(forumId: string): Observable<any> {
    this.essentialDataService.invalidateEssentialData();
    return this.http
      .put<any>(`/api/watched-forums/${forumId}/activation`, {})
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public addOrUpdateWatchRule(watchRule: IWatchRule): Observable<any> {
    return this.http
      .post<any>(`/api/watch-rules`, watchRule)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deactivateWatchedForum(forumId: string): Observable<any> {
    this.essentialDataService.invalidateEssentialData();
    return this.http
      .delete<any>(`/api/watched-forums/${forumId}/activation`)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteFirebaseRegistration(
    regId: string
  ): Observable<IFirebaseEntity> {
    return this.http
      .delete<IFirebaseEntity>(`/api/firebase-registration/${regId}`)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteWatchRule(slug: string): Observable<any> {
    return this.http
      .delete<any>(`/api/watch-rules`, {
        params: { slug }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public deleteWatchedForum(forumId: string): Observable<any> {
    this.essentialDataService.invalidateEssentialData();
    return this.http
      .delete<any>(`/api/watched-forums/${forumId}`)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public downloadFiles(userId: string): void {
    window.open(
      (environment.production ? 'https://regospect.ehog.hu' : '') +
        `/api/comment-dump/user/${userId}`
    );
  }

  public getAggregatedHeatmapForLabel(
    label: string
  ): Observable<IUserActivity> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    return this.http
      .get<IUserActivity>(`/api/heatmap/label/${label}`, {
        params: { ianaTimeZoneId }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getBulkUserForumActivity(
    userIds: string[]
  ): Observable<IUserForumActivity[]> {
    return this.http
      .post<IUserForumActivity[]>(`/api/users/bulk-fetch-activities`, {
        userIds
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http
      .get<IFirebaseEntity>(`/api/firebase-registration/${regId}`)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getForumOverallStatistics(
    hours: number = 24
  ): Observable<IWatchRuleAndStat> {
    return this.http
      .get<IWatchRuleAndStat>(`/api/forum-stats/overall`, {
        params: { hours: hours + '' }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getForumStatistics(
    slug: string,
    hours: number = 24
  ): Observable<IWatchRuleAndStat> {
    return this.http
      .get<IWatchRuleAndStat>(`/api/forum-stats/by-slug/${slug}`, {
        params: { hours: hours + '' }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getSavedMediaByUserId(
    userId: string,
    limit: number,
    offset: number
  ): Observable<IMedia[]> {
    return this.http
      .get<IMedia[]>(`/api/media/v2/by-user/${userId}`, {
        params: { limit: limit.toString(), offset: offset.toString() }
      })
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
      `/api/media/v2/by-user-sse/${userId}?${searchParams.toString()}`
    );
  }

  public getSavedMediaLastDay(
    limit: number,
    offset: number
  ): Observable<IMedia[]> {
    return this.http
      .get<IMedia[]>(`/api/media/v2/all/last-day`, {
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
      `/api/media/v2/all/last-day-sse?${searchParams.toString()}`
    );
  }

  public getSavedMediaSrc(name: string, isThumb = true): string {
    return `/media/${isThumb ? 'thumbnails' : 'full-images'}/${name}`;
  }

  public getThreadCronology(threadId: string): Observable<IChronologyView> {
    return this.http
      .get<IChronologyView>(`/api/threads/chronology/${threadId}`)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getUserActivityForHeatmap(userId: string): Observable<IUserActivity> {
    const ianaTimeZoneId = this.timezoneService.resolveCurrentTimezone();
    return this.http
      .get<IUserActivity>(`/api/heatmap/user/${userId}`, {
        params: { ianaTimeZoneId }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getWatchRules(): Observable<IWatchRule[]> {
    return this.http
      .get<IWatchRule[]>(`/api/watch-rules`, {})
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public getWatchedUserComments(
    id: string,
    limit: number = 0,
    offset: number = 0
  ): Observable<IComment[]> {
    return this.http
      .get<IComment[]>(`/api/watched-user-comments/${id}`, {
        params: {
          limit: limit + '',
          offset: offset + ''
        }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public putFirebaseRegistration(
    firebaseEntity: IFirebaseEntity
  ): Observable<IFirebaseEntity> {
    return this.http
      .put<any>(`/api/firebase-registration`, firebaseEntity)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public putWatchedForum(
    watchedForum: IWatchedForum
  ): Observable<IWatchedForum> {
    this.essentialDataService.invalidateEssentialData();
    return this.http
      .put<IWatchedForum>(`/api/watched-forums`, watchedForum)
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public searchThread(searchString: string, limit = 10): Observable<IThread[]> {
    return this.http
      .get<IThread[]>(`/api/threads/search`, {
        params: { searchString, limit: limit.toString() }
      })
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  public touchFirebaseRegistration(
    regId: string
  ): Observable<IFirebaseCheckingResult> {
    return this.http
      .put<IFirebaseCheckingResult>(`/api/firebase-registration/${regId}`, {})
      .pipe(defaultHttpErrorHandlingToastr(this.toastr));
  }

  // #endregion Public Methods (25)
}
