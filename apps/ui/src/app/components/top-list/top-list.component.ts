import { Component, OnInit } from '@angular/core';
import {ITopListEntry} from '../../interfaces';
import {BackendService} from '../../services/backend.service';

@Component({
  selector: 'regor-top-list',
  templateUrl: './top-list.component.html',
  styleUrls: ['./top-list.component.scss']
})
export class TopListComponent implements OnInit {
  public statEntries: ITopListEntry[] = [];
  public isBusy = false;
  constructor(private backendService: BackendService) { }

  public ngOnInit() {
    this.isBusy = true;
    this.backendService.getTopRegorers().subscribe(entries => {
      this.statEntries = entries;
      this.isBusy = false;
    });
  }

}
