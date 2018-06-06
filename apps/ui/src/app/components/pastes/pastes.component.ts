import {Component, OnInit} from '@angular/core';
import {ICommentWithPastes} from '../../interfaces';
import {BackendService} from '../../services/backend.service';

@Component({
  selector: 'regor-pastes',
  templateUrl: './pastes.component.html',
  styleUrls: ['./pastes.component.scss']
})
export class PastesComponent implements OnInit {
  public pastes: ICommentWithPastes[] = [];
  public isBusy = false;

  constructor(private backendService: BackendService) {
  }

  public ngOnInit() {
    this.getPastes();
  }
  public getPastes() {
    this.isBusy = true;
    this.backendService.getPastes().subscribe(pastes => {
      this.pastes = pastes;
      this.isBusy = false;
    });
  }

}
