import {AfterContentInit, Component, ElementRef, HostListener, Input, OnDestroy, ViewChild} from '@angular/core';
import {BsModalService} from 'ngx-bootstrap';
import {Subject, Subscription} from 'rxjs';
import {debounceTime, distinctUntilChanged} from 'rxjs/operators';
import {ILegacyMedia, IMedia} from '../../../interfaces';
import {MediaModalViewComponent} from '../media-modal-view/media-modal-view.component';

@Component({
  selector: 'regor-media-image-container',
  templateUrl: './media-image-container.component.html',
  styleUrls: ['./media-image-container.component.scss']
})
export class MediaImageContainerComponent implements AfterContentInit, OnDestroy {
  private sizeChanged = new Subject<number>();
  private sizeChangedSubscription: Subscription;
  @Input()
  public mediaEntries: IMedia[] = [];
  @ViewChild('mediaEntryHost')
  public mediaEntryHost: ElementRef;
  public size = 0;

  public get columns() {
    if (this.size >= 1089) {
      return 10;
    } else if (this.size >= 909) {
      return 9;
    } else if (this.size >= 669) {
      return 7;
    } else if (this.size >= 489) {
      return 6;
    } else if (this.size >= 350) {
      return 5;
    } else if (this.size >= 250) {
      return 4;
    }
    return 3;
  }

  constructor(private bsModalService: BsModalService) {
  }

  @HostListener('window:resize', ['$event'])
  private onResize() {
    this.sizeChanged.next(this.mediaEntryHost.nativeElement.offsetWidth);
  }

  public displayMedia(media: IMedia) {
    const modalRef = this.bsModalService.show(MediaModalViewComponent, {class: 'modal-lg image-dialog'}).content as MediaModalViewComponent;
    modalRef.setMedia(media, this.mediaEntries);
  }

  public ngAfterContentInit(): void {
    this.sizeChangedSubscription = this.sizeChanged
      .pipe(distinctUntilChanged(), debounceTime(40))
      .subscribe(size => {
        this.size = Math.ceil(size);
      });
    this.sizeChanged.next(this.mediaEntryHost.nativeElement.offsetWidth);
  }

  public ngOnDestroy() {
    if (this.sizeChangedSubscription) {
      this.sizeChangedSubscription.unsubscribe();
    }
  }
}
