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

/**
 * How far the real place may be from a marker, in metres, from its suggested zoom (3 country … 18 street): 100 m at
 * street level (17), doubling with every zoom level out, so a district (14) is 800 m, a city (10) 13 km and a country
 * (5) 400 km. At its own zoom the circle always looks about the same size. Null without a zoom.
 */
export function precisionRadius(zoom: number | null | undefined): number | null {
   if (zoom == null || !Number.isFinite(zoom)) return null;
   return 100 * 2 ** (17 - Math.min(Math.max(Math.round(zoom), 3), 18));
}

/** A precision radius for people: "±50 m", "±800 m", "±13 km". */
export function formatRadius(metres: number): string {
   return metres < 1000 ? `±${Math.round(metres)} m` : `±${Math.round(metres / 1000).toLocaleString('hu-HU')} km`;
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
