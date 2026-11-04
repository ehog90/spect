import { Media, SelectableMedia } from '@app/types/media.type';

export function toSelectableedMedia(media: Media, selected?: boolean): SelectableMedia;
export function toSelectableedMedia(media: Media, selected = false): SelectableMedia {
   return { selected: selected || false, media };
}

export function toRawMedia(media: SelectableMedia): Media {
   return media.media;
}

export function filterSelectedMedia(media: SelectableMedia): boolean {
   return media.selected === true;
}

export function extractMediaName(media: SelectableMedia): string {
   return media.media.name;
}
