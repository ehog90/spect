import {Component, OnInit} from '@angular/core';
import {BsModalRef} from 'ngx-bootstrap';
import {ISavedComment, IWatchRule} from '../../interfaces';

@Component({
  selector: 'regor-comments-for-watch-rule',
  templateUrl: './comments-for-watch-rule.component.html',
  styleUrls: ['./comments-for-watch-rule.component.scss']
})
export class CommentsForWatchRuleComponent implements OnInit {
  public rule: IWatchRule;
  public comments: ISavedComment[] = [];

  constructor(public modalRef: BsModalRef) {
  }

  public ngOnInit() {
  }

}
