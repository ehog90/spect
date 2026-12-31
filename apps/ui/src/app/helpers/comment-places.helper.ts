import type { MapMarker } from '@app/types/chat.type';
import type { Comment } from '@app/types/comment.type';

/** The geocoded places of a comment as map markers; empty when it has none. */
export function commentMarkers(comment: Comment): MapMarker[] {
   return (comment.geo?.places ?? []).flatMap((place) =>
      place.geocoded
         ? [
              {
                 label: place.label,
                 lat: place.geocoded.lat,
                 lon: place.geocoded.lon,
                 address: place.geocoded.address,
                 commentId: comment.commentBody.disqusId,
                 userId: comment.commentBody.author.userId,
                 approximate: place.approximate,
                 zoom: place.zoom,
              },
           ]
         : [],
   );
}

/** Whether the comment has at least one place that can be drawn on a map. */
export function hasCommentPlaces(comment: Comment): boolean {
   return (comment.geo?.places ?? []).some((place) => place.geocoded);
}

/** Downloads the markers as a KML file, which Google Earth imports (File → Import KML file). */
export function downloadKml(markers: MapMarker[], name: string, fileName: string): void {
   const xml = (value: string): string => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
   const places = markers
      .map(
         (m) =>
            `<Placemark><name>${xml(m.label)}</name>${m.address ? `<description>${xml(m.address)}</description>` : ''}` +
            // KML orders the coordinates longitude first.
            `<Point><coordinates>${m.lon},${m.lat},0</coordinates></Point></Placemark>`,
      )
      .join('');
   const kml =
      `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
      `<name>${xml(name)}</name>${places}</Document></kml>`;
   const url = URL.createObjectURL(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }));
   const link = document.createElement('a');
   link.href = url;
   link.download = fileName;
   link.click();
   URL.revokeObjectURL(url);
}

/**
 * A geocoder address ("Bakács tér, Ferencváros, IX. kerület, Budapest, 1092, Magyarország") split for display: the
 * first part and the rest, without postcodes and without the country when it is Hungary. Null without an address.
 */
export function splitAddress(address: string | null): { main: string; rest: string } | null {
   const parts = (address ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part && !/^\d{4,6}$/.test(part));
   if (parts.length > 1 && parts.at(-1) === 'Magyarország') parts.pop();
   if (parts.length === 0) return null;
   return { main: parts[0], rest: parts.slice(1).join(', ') };
}
