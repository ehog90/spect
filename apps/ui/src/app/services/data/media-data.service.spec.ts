import { TestBed } from '@angular/core/testing';
import { IMedia } from '@app/interfaces';

import { MediaDataService } from './media-data.service';

describe('MediaDataService', () => {
   let service: MediaDataService;

   beforeEach(() => {
      TestBed.configureTestingModule({});
      service = TestBed.inject(MediaDataService);
   });

   it('should be created', () => {
      expect(service).toBeTruthy();
   });

   describe('getSavedMediaSrc', () => {
      const media: IMedia = {
         resolvedUrl: '',
         isAnimated: false,
         name: 'image.gif',
         lastTime: '',
         authorId: '',
         size: 0,
         commentsCount: 0,
         lastForum: '',
         lastUserId: '',
         lastUserName: '',
      };

      it('uses the name when a versioned media item has no path', () => {
         expect(service.getSavedMediaSrc({ ...media, version: 1 }, true)).toBe(
            'https://spect.regor/spect-media/thumbnails/image.gif.jpg',
         );
      });

      it('normalizes Windows separators in versioned paths', () => {
         expect(service.getSavedMediaSrc({ ...media, version: 1, path: '2026\\10\\image.gif' })).toBe(
            'https://spect.regor/spect-media/full-images/2026/10/image.gif',
         );
      });
   });
});
