import { IMedia, ISelectableMedia } from '@app/interfaces';

export function toSelectableedMedia(media: IMedia, selected?: boolean): ISelectableMedia;
export function toSelectableedMedia(media: IMedia, selected = false): ISelectableMedia {
   return { selected: selected || false, media };
}

export function toRawMedia(media: ISelectableMedia): IMedia {
   return media.media;
}

export function filterSelectedMedia(media: ISelectableMedia): boolean {
   return media.selected === true;
}

export function extractMediaName(media: ISelectableMedia): string {
   return media.media.name;
}
