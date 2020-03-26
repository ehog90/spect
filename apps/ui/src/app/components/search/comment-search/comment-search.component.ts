import { Component, OnInit } from '@angular/core';

@Component({
   selector: 'regor-comment-search',
   templateUrl: './comment-search.component.html',
   styleUrls: ['./comment-search.component.scss']
})
export class CommentSearchComponent implements OnInit {
   public searchString = '';

   constructor() {}

   ngOnInit() {}

   search() {}

   clear() {}
}
