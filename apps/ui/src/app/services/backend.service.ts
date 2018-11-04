import {DeprecatedCommand} from "@angular/cli/commands/deprecated-impl";
import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {shareReplay} from 'rxjs/operators';
import {environment} from '../../environments/environment';
import {
  EntityType,
  IAssociatedProfiles,
  ICachedResult,
  IComment,
  ICommentWithPastes,
  IFirebaseCheckingResult,
  IFirebaseEntity,
  IMediaByForum,
  IRecentActiveEntry, IUser,
  IUserActivity,
  IUserInfo,
  IUserSearch,
  IWatchedEntity,
  IWatchedForum,
  IWatchRule,
  IWatchRuleAndStat
} from '../interfaces';
import {CommentsDataSource} from "../types";

declare const window: Window;

@Injectable()
export class BackendService {

  constructor(private http: HttpClient) {
  }

  private static routePrefix = environment.production ? '' : 'http://localhost:5003';
  private _watchedForums: Observable<IWatchedForum[]> | null;

  private static getRoute(route: string) {
    return BackendService.routePrefix + route;
  }

  public getLastRegorings(forumId: string, limit: number = 0, offset: number = 0): Observable<IComment[]> {
    return this.http.get<IComment[]>(BackendService.getRoute('/api/last-regorings'),
      forumId !== 'all' ? {
        params: {
          forumId: forumId,
          limit: limit.toString(),
          offset: offset.toString()
        }
      } : {params: {limit: limit.toString(), offset: offset.toString()}});
  }

  public watchUser(userId: string): Observable<IUser> {
    return this.http.put<IUser>(BackendService.getRoute(`/api/users/${userId}/watch`), {});
  }

  public unwatchUser(userId: string): Observable<IUser> {
    return this.http.delete<IUser>(BackendService.getRoute(`/api/users/${userId}/unwatch`));
  }

  public addLabelToUser(userId: string, label: string): Observable<IUser> {
    return this.http.put<IUser>(BackendService.getRoute(`/api/users/${userId}/label`), {}, {params: {label}});
  }

  public removeLabelFromUser(userId: string): Observable<IUser> {
    return this.http.delete<IUser>(BackendService.getRoute(`/api/users/${userId}/label`));
  }

  public getProfilesUnderLabel(label: string, excludedUserId: string | null = null): Observable<IUser[]> {
    return this.http.get<IUser[]>(BackendService.getRoute(`/api/users/labels/${label}/`), {params: {excludedUserId}});
  }

  public blockUser(userId: string): Observable<IUser> {
    return this.http.put<IUser>(BackendService.getRoute(`/api/users/${userId}/block`), {});
  }

  public unblockUser(userId: string): Observable<IUser> {
    return this.http.delete<IUser>(BackendService.getRoute(`/api/users/${userId}/unblock`), {});
  }

  public getWatchedUsers(): Observable<IUser[]> {
    return this.http.get<IUser[]>(BackendService.getRoute(`/api/users/all-watched`));
  }

  public getUserData(userId: string): Observable<IUser> {
    return this.http.get<IUser>(BackendService.getRoute(`/api/users/${userId}`));
  }

  public getWatchedUserComments(id: string, limit: number = 0, offset: number = 0): Observable<IComment[]> {
    return this.http.get<IComment[]>(BackendService.getRoute(`/api/watched-user-comments/${id}`), {
      params: {
        limit: limit + '',
        offset: offset + ''
      }
    });
  }

  public getForumOverallStatistics(hours: number = 24): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats/overall`), {params: {hours: hours + ''}});
  }

  public getForumStatistics(slug: string, hours: number = 24): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats/by-slug/${slug}`), {params: {hours: hours + ''}});
  }

  public getPastes(): Observable<ICommentWithPastes[]> {
    return this.http.get<ICommentWithPastes[]>(BackendService.getRoute(`/api/pastes`), {});
  }

  public getWatchRules(): Observable<IWatchRule[]> {
    return this.http.get<IWatchRule[]>(BackendService.getRoute(`/api/watch-rules`), {});
  }

  public addOrUpdateWatchRule(watchRule: IWatchRule): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watch-rules`), watchRule);
  }

  public deleteWatchRule(slug: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watch-rules`), {params: {slug}});
  }

  public getCommentsForWatchRule(slug: string): Observable<IComment[]> {
    return this.http.get<IComment[]>(BackendService.getRoute(`/api/saved-comments/watch-rule/${slug}`));
  }

  public touchFirebaseRegistration(regId: string): Observable<IFirebaseCheckingResult> {
    return this.http.put<IFirebaseCheckingResult>(BackendService.getRoute(`/api/firebase-registration/${regId}`), {});
  }

  public getFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http.get<IFirebaseEntity>(BackendService.getRoute(`/api/firebase-registration/${regId}`));
  }

  public putFirebaseRegistration(firebaseEntity: IFirebaseEntity): Observable<IFirebaseEntity> {
    return this.http.put<any>(BackendService.getRoute(`/api/firebase-registration`), firebaseEntity);
  }

  public deleteFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http.delete<IFirebaseEntity>(BackendService.getRoute(`/api/firebase-registration/${regId}`));
  }

  public searchUser(searchString: string): Observable<ICachedResult<IUserSearch[]>> {
    return this.http.get<ICachedResult<IUserSearch[]>>(BackendService.getRoute('/api/user-info/search-flat'), {params: {searchString}});
  }

  public getUserInfo(userId: string): Observable<ICachedResult<IUserInfo>> {
    return this.http.get<ICachedResult<IUserInfo>>(BackendService.getRoute(`/api/user-info/user/${userId}`));
  }

  public getBulkUserInfo(userIds: string[]): Observable<IUser[]> {
    return this.http.post<IUser[]>(BackendService.getRoute(`/api/users/bulk-find-users`), {userIds});
  }

  public searchComments(where: CommentsDataSource, searchString: string): Observable<IComment[]> {
    return this.http.get<IComment[]>(BackendService.getRoute(`/api/comments/search/${where}`), {params: {searchString}});
  }

  public getSavedMediaLastDay(): Observable<IMediaByForum[]> {
    return this.http.get<IMediaByForum[]>(BackendService.getRoute(`/api/media/all/last-day`));
  }

  public getSavedMedianyUserId(userId: string): Observable<IMediaByForum[]> {
    return this.http.get<IMediaByForum[]>(BackendService.getRoute(`/api/media/by-user/${userId}`));
  }

  public getUserActivityForHeatmap(userId: string, ianaTimeZoneId?: string): Observable<IUserActivity> {
    return this.http.get<IUserActivity>(
      BackendService.getRoute(`/api/heatmap/user/${userId}`), ianaTimeZoneId ? {params: {ianaTimeZoneId}} : {});
  }

  public getAssociatedProfilesFor(userId: string): Observable<IAssociatedProfiles> {
    return this.http.get<IAssociatedProfiles>(
      BackendService.getRoute(`/api/associated-profiles/${userId}`));
  }

  public addAssociatedProfilesFor(targetUserId: string, userId: string): Observable<IAssociatedProfiles> {
    return this.http.put<IAssociatedProfiles>(
      BackendService.getRoute(`/api/associated-profiles/${targetUserId}`), {}, {params: {userId}});
  }

  public removeAssociatedProfilesFor(targetUserId: string, userId: string): Observable<IAssociatedProfiles> {
    return this.http.delete<IAssociatedProfiles>(
      BackendService.getRoute(`/api/associated-profiles/${targetUserId}`), {params: {userId}});
  }

  public getRecentActiveUsers(): Observable<IRecentActiveEntry[]> {
    return this.http.get<IRecentActiveEntry[]>(BackendService.getRoute(`/api/recent-active-users`));
  }


  public downloadFiles(userId: string): void {
    window.open(
      BackendService.getRoute((environment.production ? 'https://regospect.ehog.hu' : '') + `/api/comment-dump/user/${userId}`));
  }

  public getSavedMediaSrc(name: string, isThumb = true): string {
    return BackendService.getRoute(`/media/${isThumb ? 'thumbnails' : 'full-images'}/${name}`);
  }

  public getAllWatchedForums(): Observable<IWatchedForum[]> {

    if (!this._watchedForums) {
      this._watchedForums = this.http.get<IWatchedForum[]>(
        BackendService.getRoute(`/api/watched-forums`))
        .pipe(shareReplay(1));
    }
    return this._watchedForums;
  }

  public putWatchedForum(watchedForum: IWatchedForum): Observable<IWatchedForum> {
    this._watchedForums = null;
    return this.http.put<IWatchedForum>(
      BackendService.getRoute(`/api/watched-forums`), watchedForum);
  }

  public deleteWatchedForum(forumId: string): Observable<any> {
    this._watchedForums = null;
    return this.http.delete<any>(
      BackendService.getRoute(`/api/watched-forums/${forumId}`));
  }

  public getCommentsForUserAndHour(userId: string, date: number, forumId?: string): Observable<IComment[]> {
    return this.http.get<IComment[]>(
      BackendService.getRoute(`/api/heatmap/user/${userId}/comments/${date}`),
      {params: forumId ? {forumId: forumId} : {}});
  }
}

