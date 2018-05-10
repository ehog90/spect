import {Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {
  ISavedComment,
  ITopListEntry,
  IWatchedEntity,
  ICommentWithPastes,
  IWatchRule,
  IWatchRuleAndStat,
  IFirebaseCheckingResult, IFirebaseEntity, IUserInfo, ICachedResult, EntityType, IUserSearch, IUserWatchInfo
} from '../interfaces';
import {Observable} from 'rxjs/Observable';
import {environment} from '../../environments/environment';

@Injectable()
export class BackendService {
  constructor(private http: HttpClient) {
  }

  private static routePrefix = environment.production ? '' : 'http://localhost:5003';

  private static getRoute(route: string) {
    return BackendService.routePrefix + route;
  }

  getLastRegorings(forumId: string, limit: number = 0, offset: number = 0): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute('/api/last-regorings'),
      forumId !== 'all' ? {
        params: {
          forumId: forumId,
          limit: limit.toString(),
          offset: offset.toString()
        }
      } : {params: {limit: limit.toString(), offset: offset.toString()}});
  }

  addUser(id: string, name: string): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watched-entities`), {entityId: id, name: name, type: 'USER'});
  }

  addForum(id: string, name: string): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watched-entities`), {entityId: id, name: name, type: 'FORUM'});
  }

  deleteUser(id: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watched-entities`), {params: {entityId: id}});
  }

  deleteForum(id: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watched-entities`), {params: {entityId: id}});
  }

  getWatchedUsers(): Observable<IWatchedEntity[]> {
    return this.http.get<IWatchedEntity[]>(BackendService.getRoute(`/api/watched-entities`), {params: {type: 'USER'}});
  }

  getWatchedForums(): Observable<IWatchedEntity[]> {
    return this.http.get<IWatchedEntity[]>(BackendService.getRoute(`/api/watched-entities`), {params: {type: 'FORUM'}});
  }

  getWatchedUserComments(id: string, limit: number = 0, offset: number = 0): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/watched-user-comments/${id}`), {
      params: {
        limit: limit + '',
        offset: offset + ''
      }
    });
  }

  getTopRegorers(): Observable<ITopListEntry[]> {
    return this.http.get<ITopListEntry[]>(BackendService.getRoute(`/api/stat-by-user`), {});
  }

  getForumOverallStatistics(): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats-overall`), {});
  }

  getForumStatistics(slug: string): Observable<IWatchRuleAndStat> {
    return this.http.get<IWatchRuleAndStat>(BackendService.getRoute(`/api/forum-stats/${slug}`), {});
  }

  getPastes(): Observable<ICommentWithPastes[]> {
    return this.http.get<ICommentWithPastes[]>(BackendService.getRoute(`/api/pastes`), {});
  }

  getWatchRules(): Observable<IWatchRule[]> {
    return this.http.get<IWatchRule[]>(BackendService.getRoute(`/api/watch-rules`), {});
  }

  addOrUpdateWatchRule(watchRule: IWatchRule): Observable<any> {
    return this.http.post<any>(BackendService.getRoute(`/api/watch-rules`), watchRule);
  }

  deleteWatchRule(slug: string): Observable<any> {
    return this.http.delete<any>(BackendService.getRoute(`/api/watch-rules`), {params: {slug}});
  }

  getCommentsForWatchRule(slug: string): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/saved-comments/watch-rule/${slug}`));
  }

  touchFirebaseRegistration(regId: string): Observable<IFirebaseCheckingResult> {
    return this.http.put<IFirebaseCheckingResult>(BackendService.getRoute(`/api/firebase-registration/${regId}`), {});
  }

  getFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http.get<IFirebaseEntity>(BackendService.getRoute(`/api/firebase-registration/${regId}`));
  }

  putFirebaseRegistration(firebaseEntity: IFirebaseEntity): Observable<IFirebaseEntity> {
    return this.http.put<any>(BackendService.getRoute(`/api/firebase-registration`), firebaseEntity);
  }

  deleteFirebaseRegistration(regId: string): Observable<IFirebaseEntity> {
    return this.http.delete<IFirebaseEntity>(BackendService.getRoute(`/api/firebase-registration/${regId}`));
  }

  searchUser(searchString: string): Observable<ICachedResult<IUserSearch[]>> {
    return this.http.get<ICachedResult<IUserSearch[]>>(BackendService.getRoute('/api/user-search-flat'), {params: {searchString}});
  }

  getUserInfo(userId: string): Observable<ICachedResult<IUserInfo>> {
    return this.http.get<ICachedResult<IUserInfo>>(BackendService.getRoute(`/api/user-info/${userId}`));
  }

  getBulkUserInfo(userIds: string[]): Observable<IUserWatchInfo[]> {
    return this.http.post<IUserWatchInfo[]>(BackendService.getRoute(`/api/bulk-user-info`), {userIds});
  }


  getWatchedEntity(userId: string, type: EntityType): Observable<IWatchedEntity> {
    return this.http.get<IWatchedEntity>(BackendService.getRoute(`/api/watched-entities/${userId}`), {params: {type}});
  }

  searchComments(where: '24hr' | 'all', searchString: string): Observable<ISavedComment[]> {
    return this.http.get<ISavedComment[]>(BackendService.getRoute(`/api/comment-search/${where}`), {params: {searchString}});
  }
}

