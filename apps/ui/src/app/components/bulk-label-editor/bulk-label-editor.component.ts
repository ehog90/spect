import { Component, OnInit } from "@angular/core";
import { IUser } from "@app/interfaces";
import { createMonitor, monitor } from "@rx/stream-monitor";
import { BackendService } from "@services/backend.service";



type DragAction = 'ADD' | 'REMOVE';

@Component({
  selector: 'regor-bulk-label-editor',
  templateUrl: './bulk-label-editor.component.html',
  styleUrls: ['./bulk-label-editor.component.scss']
})
export class BulkLabelEditorComponent implements OnInit {

  public label: string | null;
  public searchString: string | null;
  public streamMonitor = createMonitor();
  public addMonitor = createMonitor();
  public removeMonitor = createMonitor();
  public results: IUser[] | null;

  constructor(private backendService: BackendService) {
  }
  public ngOnInit() {
  }

  public search() {
    if (!this.searchString) {
      return;
    }
    this.results = null;
    this.backendService.searchUser(this.searchString)
      .pipe(monitor(this.streamMonitor))
      .subscribe(x => {
        this.results = x;
      });
  }

  public clear() {
    this.searchString = null;
  }

  public clearLabel() {
    this.label = null;
  }
  public onAction(dragAction: DragAction, event: any) {
    const user = event.data as IUser;
    if (dragAction === 'ADD') {
      this.backendService.addLabelToUser(user.userId, this.label)
        .pipe(monitor(this.addMonitor)).subscribe(res => {
        const resultUser = this.results.find(x => x.userId === res.userId);
        resultUser.label = res.label;
      });
      return;
    }
    this.backendService.removeLabelFromUser(user.userId)
      .pipe(monitor(this.removeMonitor)).subscribe(res => {
      const resultUser = this.results.find(x => x.userId === res.userId);
      resultUser.label = null;
    });
  }

  public onKeyDown(event) {
    if (event.key === 'Enter') {
      this.search();
    }
  }
}
