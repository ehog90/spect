import { TestBed, inject } from '@angular/core/testing';

import { CommentHelperService } from './comment-helper.service';

describe('CommentHelperService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CommentHelperService]
    });
  });

  it('should be created', inject([CommentHelperService], (service: CommentHelperService) => {
    expect(service).toBeTruthy();
  }));
});
