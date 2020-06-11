import { IMedia, ISelectableMedia } from '@app/interfaces';

export function toSelectableedMedia(media: IMedia): ISelectableMedia;
export function toSelectableedMedia(media: IMedia, selected: boolean = false): ISelectableMedia {
   return { selected: selected || false, media };
}
