import { CommentHeaderPipe } from './comment-header.pipe';

describe('CommentHeaderPipe', () => {
   it('create an instance', () => {
      const pipe = new CommentHeaderPipe();
      expect(pipe).toBeTruthy();
   });
});
