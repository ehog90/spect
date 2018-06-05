import {Component, HostListener, OnInit} from '@angular/core';
import {BsModalRef} from 'ngx-bootstrap';
import {ISavedMedia} from '../../../interfaces';
import {BackendService} from '../../../services/backend.service';

@Component({
  selector: 'regor-media-modal-view',
  templateUrl: './media-modal-view.component.html',
  styleUrls: ['./media-modal-view.component.scss']
})
export class MediaModalViewComponent {
  public media: ISavedMedia | null;
  public imageView = true;

  constructor(public modalRef: BsModalRef, public backendService: BackendService) {
  }
  public downloadImg() {
    const link = document.createElement('a');
    link.href = this.backendService.getSavedMediaSrc(this.media.name, false);
    link.download = this.media.lastForum + '_' + this.media.name;
    document.body.appendChild(link);
    link.click();
  }

  public toggleComments() {
    this.imageView = !this.imageView;
  }


}
