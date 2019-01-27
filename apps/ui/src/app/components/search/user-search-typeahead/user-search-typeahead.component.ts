import { Component, EventEmitter, Input, OnInit, Output } from "@angular/core";
import { TypeaheadMatch } from "ngx-bootstrap";
import { Observable } from "rxjs";
import { IUser } from "../../../interfaces";
import { ICachedUser } from './../../../interfaces';
import { BackendService } from "./../../../services/backend.service";

@Component({
  selector: "regor-user-search-typeahead",
  templateUrl: "./user-search-typeahead.component.html",
  styleUrls: ["./user-search-typeahead.component.scss"]
})
export class UserSearchTypeaheadComponent implements OnInit {
  public searchString = "";
  @Output() public userSelected = new EventEmitter<IUser>();
  @Input() public placeholder = "Felhasználó keresése";

  constructor(private backendService: BackendService) {}
  public ngOnInit() {}

  public onTyping(searchString: string): Observable<ICachedUser[]> {
    return this.backendService.searchUserFromCache(searchString, 10);
  }

  public typeaheadOnSelect(e: TypeaheadMatch): void {
    this.userSelected.emit(e.item);
    this.searchString = null;
  }
}
