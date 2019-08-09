import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { ICachedUser, IThread, IUser } from '@app/interfaces';
import { BackendService } from '@services/backend.service';
import { TypeaheadMatch } from 'ngx-bootstrap';
import { Observable } from 'rxjs';

@Component({
  selector: 'regor-thread-search-typeahead',
  templateUrl: './thread-search-typeahead.component.html',
  styleUrls: ['./thread-search-typeahead.component.scss']
})
export class ThreadSearchTypeaheadComponent implements OnInit {
  public searchString = "";
  @Output() public threadSelected = new EventEmitter<IThread>();
  @Input() public placeholder = "Thread keresése";


  constructor(private backendService: BackendService) {}
  public ngOnInit() {}

  public onTyping(searchString: string): Observable<IThread[]> {
    return this.backendService.searchForThread(searchString);
  }

  public typeaheadOnSelect(e: TypeaheadMatch): void {
    this.threadSelected.emit(e.item);
    this.searchString = null;
  }

}
