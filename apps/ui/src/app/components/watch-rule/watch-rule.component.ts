import { Component, ElementRef, ViewChild } from "@angular/core";
import { IWatchRule } from "@app/interfaces";
import { BackendService } from "@services/backend.service";
import { remove, uniq } from "lodash";
import { BsModalRef } from "ngx-bootstrap";
import { Subject } from "rxjs";

@Component({
  selector: "regor-watch-rule",
  templateUrl: "./watch-rule.component.html",
  styleUrls: ["./watch-rule.component.scss"]
})
export class WatchRuleComponent {
  public isInEditMode = false;
  public matchKeywordsSubject = new Subject<string>();
  public ignoredKeywordsSubject = new Subject<string>();
  public savedSubject = new Subject<boolean>();
  public matchKeywords: string[] = [];
  public ignoredKeywords: string[] = [];
  public name: string;
  public saveComments = true;
  public get isValid(): boolean {
    return (
      this.name &&
      (this.ignoredKeywords.length > 0 || this.matchKeywords.length > 0)
    );
  }

  @ViewChild("matchRuleInput", {static: true})
  public matchRuleInput: ElementRef;
  @ViewChild("ignoreRuleInput", {static: true})
  public ignoreRuleInput: ElementRef;

  constructor(
    public modalRef: BsModalRef,
    private backendService: BackendService
  ) {
    this.matchKeywordsSubject.subscribe((value) => this.addMatchKeyword(value));
    this.ignoredKeywordsSubject.subscribe((value) =>
      this.addIgnoreKeyword(value)
    );
  }

  private addMatchKeyword(value: string) {
    if (value && value.length > 1) {
      if (value[value.length - 1] === ",") {
        const toInsert = value.substr(0, value.length - 1).toLowerCase();
        this.matchKeywords.push(toInsert);
        this.matchKeywords = uniq(this.matchKeywords).sort();
        this.matchRuleInput.nativeElement.reputation = "";
        this.ignoredKeywords = remove(
          this.ignoredKeywords,
          (x) => x !== toInsert
        );
      }
    }
  }

  private addIgnoreKeyword(value: string) {
    if (value && value.length > 1) {
      if (value[value.length - 1] === ",") {
        const toInsert = value.substr(0, value.length - 1).toLowerCase();
        this.ignoredKeywords.push(toInsert);
        this.ignoredKeywords = uniq(this.ignoredKeywords).sort();
        this.ignoreRuleInput.nativeElement.reputation = "";
        this.matchKeywords = remove(this.matchKeywords, (x) => x !== toInsert);
      }
    }
  }

  public removeMatchKeyword(kw: string) {
    this.matchKeywords = remove(this.matchKeywords, (x) => x !== kw);
  }
  public removeIgnoreKeyword(kw: string) {
    this.ignoredKeywords = remove(this.ignoredKeywords, (x) => x !== kw);
  }
  public saveRule() {
    const watchRule: IWatchRule = {
      saveComments: this.saveComments,
      name: this.name,
      ignoreRules: this.ignoredKeywords,
      matchRules: this.matchKeywords
    };
    this.backendService.addOrUpdateWatchRule(watchRule).subscribe((x) => {
      this.modalRef.hide();
      this.savedSubject.next(true);
    });
  }
}
