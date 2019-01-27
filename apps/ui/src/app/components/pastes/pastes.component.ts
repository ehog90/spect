import { Component, OnInit } from '@angular/core';

import { ICommentWithPastes } from '../../interfaces';
import { createMonitor, monitor } from '../../rx-extensions';
import { BackendService } from '../../services';

@Component({
  selector: "regor-pastes",
  templateUrl: "./pastes.component.html",
  styleUrls: ["./pastes.component.scss"]
})
export class PastesComponent implements OnInit {
  public pastes: ICommentWithPastes[] = [];
  public streamMonitor = createMonitor();

  constructor(private backendService: BackendService) {}

  public ngOnInit() {
    this.getPastes();
  }

  public getPastes() {
    this.backendService
      .getPastes()
      .pipe(monitor(this.streamMonitor))
      .subscribe((pastes) => {
        this.pastes = pastes.filter(x => !!x.originalComment);
      });
  }
}
