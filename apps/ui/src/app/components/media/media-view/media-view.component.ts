import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {BsModalService} from 'ngx-bootstrap';
import {forkJoin, of} from 'rxjs';
import {map} from 'rxjs/operators';
import {IMediaByForum, IUserInfo, IWatchedForum} from '../../../interfaces';
import {BackendService, GlyphService} from '../../../services';

type PicturesToDisplay = 'ALL' | 'GIF' | 'STILL';

@Component({
  selector: 'regor-media-view',
  templateUrl: './media-view.component.html',
  styleUrls: ['./media-view.component.scss']
})
export class MediaViewComponent implements OnInit {

  private _savedMediaByForum: IMediaByForum[] = [];
  private _picturesToDisplay: PicturesToDisplay = 'ALL';
  public savedMediaByForum: IMediaByForum[] = [];
  public watchedForums: IWatchedForum[] = [];
  public isBusy = false;
  public userInfo: IUserInfo | null = null;
  public collapsedByDefault = false;

  public get picturesToDisplay() {
    return this._picturesToDisplay;
  }

  public set picturesToDisplay(value: PicturesToDisplay) {
    this._picturesToDisplay = value;
    switch (this._picturesToDisplay) {
      case 'ALL':
        this.savedMediaByForum = this._savedMediaByForum;
        break;
      case 'GIF':
        this.savedMediaByForum = this._savedMediaByForum.map(x => {
          return {forum: x.forum, savedMediae: x.savedMediae.filter(y => y.isAnimated)};
        }).filter(y => y.savedMediae.length > 0);
        break;
      case 'STILL':
      default:
        this.savedMediaByForum = this._savedMediaByForum.map(x => {
          return {forum: x.forum, savedMediae: x.savedMediae.filter(y => !y.isAnimated)};
        }).filter(y => y.savedMediae.length > 0);
    }
  }

  constructor(public backendService: BackendService,
              private bsModalService: BsModalService,
              private activatedRoute: ActivatedRoute,
              private router: Router,
              public glyphService: GlyphService) {
  }

  public ngOnInit() {
    this.getImages();
  }

  public setPicturesToDisplay(picturesToDisplay: PicturesToDisplay) {
    this.picturesToDisplay = picturesToDisplay;
  }

  public getImages() {
    this.activatedRoute.params.subscribe(x => {
      this.collapsedByDefault = x['expand'];
      const mediaSource = x['userId'] === 'all' ? this.backendService.getSavedMediaLastDay() :
        this.backendService.getSavedMedianyUserId(x['userId']);
      const userInfoSource = x['userId'] === 'all' ? of({result: null}) :
        this.backendService.getUserInfo(x['userId']);
      this.isBusy = true;
      this.isBusy = true;

      forkJoin(mediaSource, userInfoSource, this.backendService.getAllWatchedForums())
        .pipe(map(results => ({savedMedia: results[0], userInfo: results[1], watchedForums: results[2]})))
        .subscribe(results => {
          this.isBusy = false;
          this._savedMediaByForum = results.savedMedia.filter(y => y.savedMediae.length > 0);
          this.watchedForums = results.watchedForums;
          this.userInfo = results.userInfo.result;
          this.picturesToDisplay = "ALL";
        }, error => {
          this.isBusy = false;
        });
    });
  }

  public openFiles() {
    this.router.navigate(['user-file', this.userInfo.userId]);
  }

  public getWatchedForumFor(forumId: string): IWatchedForum | null {
    return this.watchedForums.find(x => x.disqusID === forumId);
  }
}
