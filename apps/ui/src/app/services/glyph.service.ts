import { Injectable } from '@angular/core';

@Injectable( {
    providedIn: 'root'
  }

) export class GlyphService {
  // #region Properties (1)

  private availableGlyphs = {
    'channel-lopotok': true,
      kuruc: true,
      alfahir: true,
      '444hu': true,
      '888hu': true,
      feregorszag: true,
      hvg: true
  }

  ;

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor() {}

  // #endregion Constructors (1)

  // #region Public Methods (1)

  public forumHasGlyph(forum: string): boolean {
    return this.availableGlyphs[forum] || false;
  }

  // #endregion Public Methods (1)
}
