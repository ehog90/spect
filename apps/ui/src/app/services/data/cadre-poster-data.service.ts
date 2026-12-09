import { Injectable, inject } from '@angular/core';
import { CadrePosterData, PosterProgressReporter, PosterStepId } from '@app/types/cadre-poster.type';
import { Media } from '@app/types/media.type';
import { User } from '@app/types/user.type';
import { buildPosterWordCloud, loadImage, POSTER_IMAGE_COUNT } from '@helpers/cadre-poster.helper';
import { CommentDataService } from '@services/data/comment-data.service';
import { MediaDataService } from '@services/data/media-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { firstValueFrom } from 'rxjs';
import { take, takeWhile, toArray } from 'rxjs/operators';

const DAY_MS = 86_400_000;
// The stream is newest first and stops at the window's start, so this only bounds the worst case.
const IMAGE_STREAM_LIMIT = 60;
// Finding the images is the first half of the images step, loading their thumbnails the second.
const IMAGE_FIND_SHARE = 0.4;

/**
 * Fetches the data of the downloadable cadre sheet. It is independent from what the sheet displays: every part
 * is requested again for the chosen time window, and its progress is reported step by step.
 */
@Injectable({ providedIn: 'root' })
export class CadrePosterDataService {
   private readonly userDataService = inject(UserDataService);
   private readonly commentDataService = inject(CommentDataService);
   private readonly mediaDataService = inject(MediaDataService);

   /** Only the activity is required; a part that fails otherwise just stays empty on the image. */
   public async load(user: User, days: number, report: PosterProgressReporter): Promise<CadrePosterData> {
      const cutoff = Date.now() - days * DAY_MS;
      const [activity, benchmarkHistory, avatar, images, wordCloud] = await Promise.all([
         this.step(report, 'activity', async () => {
            const profile = await firstValueFrom(
               this.userDataService.getUserData(user.userId, true, false, false),
            );
            report('activity', { detail: `${profile.hourlyStatistics.dailyActivity.length} nap adata` });
            return profile.hourlyStatistics;
         }),
         this.step(report, 'benchmark', async () => {
            const profile = await firstValueFrom(
               this.userDataService.getUserData(user.userId, false, false, true),
            );
            const history = profile.benchmarkHistory ?? [];
            report('benchmark', { detail: `${history.length} mérési pont` });
            return history;
         }),
         this.step(report, 'avatar', async () => {
            const image = await loadImage(`/avatars/${encodeURIComponent(user.lastKnownNames.userName)}.jpg`);
            report('avatar', { detail: image ? null : 'Nincs profilkép' });
            return image;
         }),
         this.step(report, 'images', () => this.loadImages(user.userId, cutoff, report)),
         this.step(report, 'wordCloud', async () => {
            const counts = await firstValueFrom(
               this.commentDataService.getWordCloudByUser(user.userId, days, true),
            );
            report('wordCloud', { progress: 0.6, detail: `${Object.keys(counts).length} különböző szó` });
            return buildPosterWordCloud(counts);
         }),
      ]);

      if (!activity) {
         throw new Error('A hőtérkép adatai nem érhetők el.');
      }
      return { activity, benchmarkHistory: benchmarkHistory ?? [], avatar, images: images ?? [], wordCloud };
   }

   /** Runs one part of the load, mirroring its lifecycle into the progress; null if it failed. */
   private async step<T>(
      report: PosterProgressReporter,
      id: PosterStepId,
      work: () => Promise<T>,
   ): Promise<T | null> {
      report(id, { status: 'active', progress: 0 });
      try {
         const result = await work();
         report(id, { status: 'done', progress: 1 });
         return result;
      } catch {
         report(id, { status: 'error', progress: 1, detail: 'Nem sikerült betölteni' });
         return null;
      }
   }

   private async loadImages(
      userId: string,
      cutoff: number,
      report: PosterProgressReporter,
   ): Promise<HTMLImageElement[]> {
      const media = await firstValueFrom(
         this.mediaDataService.getSavedMediaByUserIdStream(userId, 'ALL', 'ALL', IMAGE_STREAM_LIMIT).pipe(
            takeWhile((item) => isWithinWindow(item, cutoff)),
            take(POSTER_IMAGE_COUNT),
            toArray(),
         ),
      );
      const found = media.length;
      report('images', {
         progress: IMAGE_FIND_SHARE,
         detail: found ? `${found} kép található, letöltés…` : 'Nincs kép az időszakban',
      });

      let loaded = 0;
      const images = await Promise.all(
         media.map(async (item) => {
            const image = await loadImage(this.mediaDataService.getSavedMediaSrc(item, true));
            loaded++;
            report('images', {
               progress: IMAGE_FIND_SHARE + (loaded / found) * (1 - IMAGE_FIND_SHARE),
               detail: `${loaded} / ${found} kép letöltve`,
            });
            return image;
         }),
      );
      return images.filter((image): image is HTMLImageElement => image !== null);
   }
}

function isWithinWindow(media: Media, cutoff: number): boolean {
   const time = new Date(media.lastTime).getTime();
   return Number.isNaN(time) || time >= cutoff;
}
