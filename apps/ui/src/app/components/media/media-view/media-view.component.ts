import {Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from '@angular/router';
import {BsModalService} from 'ngx-bootstrap';
import {forkJoin, of} from 'rxjs';
import {map} from 'rxjs/operators';
import {ISavedMedia, ISavedMediaByForum, IUserInfo, IWatchedEntity} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';
import {GlyphService} from '../../../services/glyph.service';
import {MediaModalViewComponent} from '../media-modal-view/media-modal-view.component';

@Component({
  selector: 'regor-media-view',
  templateUrl: './media-view.component.html',
  styleUrls: ['./media-view.component.scss']
})
export class MediaViewComponent implements OnInit {

  public savedMediaByForum: ISavedMediaByForum[] = [];
  public watchedForums: IWatchedEntity[] = [];
  public isBusy = false;
  public userInfo: IUserInfo | null = null;
  public collapsedByDefault = false;

  constructor(public backendService: BackendService,
              private bsModalService: BsModalService,
              private activatedRoute: ActivatedRoute,
              private router: Router,
              public glyphService: GlyphService) {
  }

  public ngOnInit() {
    this.getImages();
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

      forkJoin(mediaSource, userInfoSource, this.backendService.getWatchedForums())
        .pipe(map(results => ({savedMedia: results[0], userInfo: results[1], watchedForums: results[2]})))
        .subscribe(results => {
          this.isBusy = false;
          this.savedMediaByForum = results.savedMedia.filter(y => y.savedMediae.length > 0);
          this.watchedForums = results.watchedForums;
          this.userInfo = results.userInfo.result;
        }, error => {
          this.isBusy = false;
        });
    });
  }

  public openFiles() {
    this.router.navigate(['user-file', this.userInfo.userId]);
  }

  public displayMedia(media: ISavedMedia) {
    const modalRef = this.bsModalService.show(MediaModalViewComponent, {class: 'modal-lg'}).content as MediaModalViewComponent;
    modalRef.media = media;
  }

  public getWatchedForumFor(forumId: string): IWatchedEntity | null {
    return this.watchedForums.find(x => x.entityId === forumId);
  }
}
