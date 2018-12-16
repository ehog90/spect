import {Component, OnInit, Renderer2} from '@angular/core';
import {Router} from '@angular/router';
import {BsLocaleService} from "ngx-bootstrap";
import {BackendService} from './services/backend.service';
import {MessagingService} from './services/messaging.service';
import {ServiceWorkerService} from './services/service-worker.service';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';
declare const $: any;

@Component({
  selector: 'regor-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  public firebaseStatus: FirebaseStatus = 'UNKNOWN';
  public searchString = '';
  constructor(
    private messagingService: MessagingService,
    private swService: ServiceWorkerService,
    private router: Router,
    private renderer: Renderer2,
    private localeService: BsLocaleService,
    private backendService: BackendService) {
    this.localeService.use("hu");
  }

  public toggleSidebar() {
    $('#sidebar').addClass('active');
    $('.overlay').addClass('active');
    $('.collapse.in').toggleClass('in');
    $('a[aria-expanded=true]').attr('aria-expanded', 'false');
  }
  public async ngOnInit() {
    const _this = this;
    $('#dismiss, .overlay, ul.components>li>a').on('click', function () {
      $('#sidebar').removeClass('active');
      $('.overlay').removeClass('active');
      _this.searchString = '';
    });
    try {
      const isRegistered = await this.swService.isFirebaseServiceRegistered();
      if (isRegistered) {
        const token = await this.messagingService.getPermissionAndUpdate();
        if (!token) {
          this.firebaseStatus = 'ERROR';
          return;
        }
        this.backendService.touchFirebaseRegistration(token).subscribe(result => this.firebaseStatus = 'OK',
          error => {
            if (error.status === 404) {
              this.firebaseStatus = 'EXPIRED';
            } else {
              this.firebaseStatus = 'ERROR';
            }
          });
      }
    } catch (e) {
      this.firebaseStatus = 'ERROR';
    }
  }

  public openStartPage() {
    this.router.navigate(['latest', 'all']);
  }
}
