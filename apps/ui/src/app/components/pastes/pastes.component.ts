import { Component, OnInit } from '@angular/core';
import { ICommentWithPastes } from '@app/interfaces';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';

@Component({
  selector: 'regor-pastes',
  templateUrl: './pastes.component.html',
  styleUrls: ['./pastes.component.scss']
})
export class PastesComponent implements OnInit {
  // #region Properties (2)

  public pastes: ICommentWithPastes[] = [];
  public streamMonitor = createMonitor();

  // #endregion Properties (2)

  // #region Constructors (1)

  constructor(private backendService: BackendService) {}

  // #endregion Constructors (1)

  // #region Public Methods (2)

  public getPastes() {
    this.backendService
      .getPastes()
      .pipe(monitor(this.streamMonitor))
      .subscribe((pastes) => {
        this.pastes = pastes.filter((x) => !!x.originalComment);
      });
  }

  public ngOnInit() {
    this.getPastes();
  }

  // #endregion Public Methods (2)
}
