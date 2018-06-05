import {Injectable} from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class GlyphService {

  private availableGlyphs = {
    'channel-lopotok': true,
    kuruc: true,
    alfahir: true,
    '444hu': true,
    '888hu': true,
    hvg: true,
  };

  public forumHasGlyph(forum: string): boolean {
    return this.availableGlyphs[forum] || false;
  }

  constructor() {
  }
}
