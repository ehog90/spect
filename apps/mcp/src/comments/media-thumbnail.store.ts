import type { SavedMediaEntity } from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export type Thumbnail = { data: Buffer; mimeType: string };

/** Reads saved media thumbnails from the shared media directory (`MEDIA_BASE_DIR`, mounted read-only). */
@Injectable()
export class MediaThumbnailStore {
  private readonly thumbnailsDir = resolve(
    process.env.MEDIA_BASE_DIR ?? '/dm',
    'thumbnails',
  );

  /** Null when the thumbnail file does not exist. */
  async read(media: SavedMediaEntity): Promise<Thumbnail | null> {
    // Media saved before versioning (no version) has a JPEG thumbnail named after the media; current media keeps a
    // WebP thumbnail under the same relative path as the full image.
    const legacy = media.v === null || media.v === undefined;
    const relativePath = legacy ? `${media.name}.jpg` : media.p;
    if (!relativePath || relativePath.trim().length === 0) {
      return null;
    }
    const fullPath = resolve(this.thumbnailsDir, relativePath);
    if (!fullPath.startsWith(this.thumbnailsDir + sep)) {
      return null;
    }
    try {
      if (!(await stat(fullPath)).isFile()) {
        return null;
      }
    } catch {
      return null;
    }
    return {
      data: await readFile(fullPath),
      mimeType: legacy ? 'image/jpeg' : 'image/webp',
    };
  }
}
