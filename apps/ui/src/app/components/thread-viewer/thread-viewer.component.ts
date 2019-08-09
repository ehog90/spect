import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IThread } from '@app/interfaces';

@Component({
  selector: 'regor-thread-viewer',
  templateUrl: './thread-viewer.component.html',
  styleUrls: ['./thread-viewer.component.scss']
})
export class ThreadViewerComponent implements OnInit {

  constructor(private router: Router) { }

  public ngOnInit() {
  }

  public navigateToThread(thread: IThread) {
    this.router.navigate(['thread-viewer'], {queryParams: {threadId: thread.threadId}});
  }

}
