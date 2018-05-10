import {Component, OnInit} from '@angular/core';
import {MessagingService} from './messaging.service';
import {ServiceWorkerService} from './service-worker.service';
import {BackendService} from './services/backend.service';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  public firebaseStatus: FirebaseStatus = 'UNKNOWN';

  constructor(
    private messagingService: MessagingService,
    private swService: ServiceWorkerService,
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
}
