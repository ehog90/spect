import {Component, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {BackendService} from './services/backend.service';
import {MessagingService} from './services/messaging.service';
import {ServiceWorkerService} from './services/service-worker.service';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';

@Component({
  selector: 'regor-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  public firebaseStatus: FirebaseStatus = 'UNKNOWN';

  constructor(
    private messagingService: MessagingService,
    private swService: ServiceWorkerService,
    private router: Router,
    private backendService: BackendService) {
  }

  public async ngOnInit() {
    const isRegistered = await this.swService.isFirebaseServiceRegistered();
    if (isRegistered) {
      try {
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
      } catch (e) {
        this.firebaseStatus = 'ERROR';
      }
    }
  }

  public openStartPage() {
    this.router.navigate(['latest', 'all']);
  }

}
