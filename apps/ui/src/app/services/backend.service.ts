import {HttpClient} from '@angular/common/http';
import {Injectable} from '@angular/core';
import {Observable} from 'rxjs';
import {environment} from '../../environments/environment';
import {
  EntityType,
  ICachedResult,
  ICommentWithPastes,
  IFirebaseCheckingResult,
  IFirebaseEntity,
  ISavedComment, ISavedCommentWithSimilarity, ISavedMediaByForum,
  ITopListEntry, IUserInfo, IUserSearch, IUserWatchInfo, IWatchedEntity, IWatchRule, IWatchRuleAndStat
} from '../interfaces';

declare const window: Window;

@Injectable()
export class BackendService {
  constructor(private http: HttpClient) {
  }

  private static routePrefix = environment.production ? '' : 'http://localhost:5003';

  private static getRoute(route: string) {
    return BackendService.routePrefix + route;
  }

  public getLastRegorings(forumId: string, limit: number = 0, offset: number = 0): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute('/api/last-regorings'),
      forumId !== 'all' ? {
        params: {
          forumId: forumId,
          limit: limit.toString(),
          offset: offset.toString()
        }
      } : {params: {limit: limit.toString(), offset: offset.toString()}});
  }

  public addUser(id: string, name: string): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watched-entities`), {entityId: id, name: name, type: 'USER'});
  }

  public addForum(id: string, name: string): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watched-entities`), {entityId: id, name: name, type: 'FORUM'});
  }

  public deleteUser(id: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watched-entities`), {params: {entityId: id}});
  }

  public deleteForum(id: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watched-entities`), {params: {entityId: id}});
  }

  public getWatchedUsers(): Observable<IWatchedEntity[]> {
    return this.http.get<IWatchedEntity[]>(BackendService.getRoute(`/api/watched-entities`), {params: {type: 'USER'}});
  }

  public getWatchedForums(): Observable<IWatchedEntity[]> {
    return this.http.get<IWatchedEntity[]>(BackendService.getRoute(`/api/watched-entities`), {params: {type: 'FORUM'}});
  }

  public getWatchedUserComments(id: string, limit: number = 0, offset: number = 0): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/watched-user-comments/${id}`), {
      params: {
        limit: limit + '',
        offset: offset + ''
      }
    });
  }

  public getTopRegorers(): Observable<ITopListEntry[]> {
    return this.http.get<ITopListEntry[]>(BackendService.getRoute(`/api/stat-by-user`), {});
  }

  public getForumOverallStatistics(): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats-overall`), {});
  }

  public getForumStatistics(slug: string): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats/${slug}`), {});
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

  public getCommentsForWatchRule(slug: string): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/saved-comments/watch-rule/${slug}`));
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
    return this.http.get<ICachedResult<IUserSearch[]>>(BackendService.getRoute('/api/user-search-flat'), {params: {searchString}});
  }

  public getUserInfo(userId: string): Observable<ICachedResult<IUserInfo>> {
    return this.http.get<ICachedResult<IUserInfo>>(BackendService.getRoute(`/api/user-info/${userId}`));
  }

  public getBulkUserInfo(userIds: string[]): Observable<IUserWatchInfo[]> {
    return this.http.post<IUserWatchInfo[]>(BackendService.getRoute(`/api/bulk-user-info`), {userIds});
  }


  public getWatchedEntity(userId: string, type: EntityType): Observable<IWatchedEntity> {
    return this.http.get<IWatchedEntity>(BackendService.getRoute(`/api/watched-entities/${userId}`), {params: {type}});
  }

  public searchComments(where: string, searchString: string): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/comment-search/${where}`), {params: {searchString}});
  }

  public getSavedMediaLastDay(): Observable<ISavedMediaByForum[]> {
    return this.http.get<ISavedMediaByForum[]>(BackendService.getRoute(`/api/media/all/last-day`));
  }
  public getSavedMedianyUserId(userId: string): Observable<ISavedMediaByForum[]> {
    return this.http.get<ISavedMediaByForum[]>(BackendService.getRoute(`/api/media/by-user/${userId}`));
  }

  public downloadFiles(userId: string): void {
    window.open(BackendService.getRoute(`/api/download/user-comments/${userId}`));
  }

  public getSavedMediaSrc(name: string, isThumb = true): string {
    return BackendService.getRoute(`/media/${isThumb ? 'thumbnails' : 'full-images'}/${name}`);
  }
}

