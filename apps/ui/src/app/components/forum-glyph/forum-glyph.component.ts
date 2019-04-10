import { Component, Input } from "@angular/core";
import { IVisualData } from "@app/interfaces";
import { GlyphService } from "@services/glyph.service";


@Component({
  selector: "regor-forum-glyph",
  templateUrl: "./forum-glyph.component.html",
  styleUrls: ["./forum-glyph.component.scss"]
})
export class ForumGlyphComponent {
  private static removeTheseFromTheId = ["channel-", "forum-", "-"];

  @Input() public forumId: string;
  @Input() public showFallback = true;
  @Input() public visualData: IVisualData;

  constructor(public glyphService: GlyphService) {}
}
