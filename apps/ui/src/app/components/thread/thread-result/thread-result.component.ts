import { Component, Input, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { dereferLink, getDiscussionUrl } from '@helpers/string.helper';

import { IThread, IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { GlyphService } from './../../../services/glyph.service';

@Component({
   selector: 'regor-thread-result',
   templateUrl: './thread-result.component.html',
   styleUrls: ['./thread-result.component.scss'],
})
export class ThreadResultComponent implements OnInit {
   @Input()
   public thread: IThread;
   public watchedForum: IWatchedForum | null;

   constructor(
      public glyphService: GlyphService,
      public essentialDataService: EssentialDataService,
      private router: Router
   ) {}

   public get dereferedPageLink() {
      return dereferLink(this.thread.link);
   }

   public get discussionUrl(): string {
      return this.thread != null && this.watchedForum != null
         ? getDiscussionUrl(this.watchedForum.disqusID, this.thread.slug)
         : '';
   }

   public ngOnInit(): void {
      this.essentialDataService.getForumInfo(this.thread.forumId).subscribe((x) => {
         console.log(this.thread.forumId, x);
         this.watchedForum = x;
      });
   }
   public navigateToThread(thread: IThread) {
      this.router.navigate(['thread-view'], {
         queryParams: { threadId: thread.threadId },
      });
   }
}
