import { Component, Input } from "@angular/core";
import { IVisualData } from "@app/interfaces";
import { maybe } from "@maybe/maybe";
import { BackendService } from "@services/backend.service";
import { GlyphService } from "@services/glyph.service";
import { find, first } from "lodash";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

@Component({
  selector: "regor-forum-glyph",
  templateUrl: "./forum-glyph.component.html",
  styleUrls: ["./forum-glyph.component.scss"]
})
export class ForumGlyphComponent {
  @Input() public forumId: string;
  @Input() public showFallback = true;
  @Input() public visualData: IVisualData;

  public get forumName(): Observable<string> {
    return this.backendService.getEssentialData().pipe(
      map((x) =>
        maybe(find(x.watchedForums, (f) => f.disqusID === this.forumId))
          .map((f) => f.name)
          .orElse(this.forumId)
      )
    );
  }

  constructor(
    public glyphService: GlyphService,
    private backendService: BackendService
  ) {}
}
