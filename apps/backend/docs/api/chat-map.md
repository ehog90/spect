# Chat — map (`maps`)

The chat can answer with a map. A `maps` block comes with the answer when

- the user asks where a place is ("Hol van Sal Rei?", "Hol van a Beller Imre utca Budapesten?"): always, with the best match (or the first two or three when the name is ambiguous), or
- the user asks Claude to analyse comments and they mention where someone was or is ("ma a Bakács téren voltam Budapesten"): one marker per place, with the `commentId` of the comment.

Claude geocodes with the MCP tool `geocode_place` (OpenStreetMap Nominatim, free; about one second per place, cached) and passes only the coordinates it got from there. The chat loads nothing more: **the UI draws the map** from the block (for example with Leaflet and OSM tiles; attribution "© OpenStreetMap contributors" is required).

```ts
export type ChatResponse = {
   // …existing fields…
   /** At most one block. Empty array when there is no map; never null in new answers (read old turns with `?? []`). */
   maps: MapBlock[];
};

export type MapBlock = {
   /** 1-20 places, most relevant first. */
   markers: MapMarker[];
};

export type MapMarker = {
   /** Short name of the place as asked or written, for example "Bakács tér". */
   label: string;
   /** Latitude, -90 to 90. */
   lat: number;
   /** Longitude, -180 to 180. */
   lon: number;
   /** Full name from the geocoder; null when not given. */
   address: string | null;
   /** Disqus ID of the comment that mentions the place; null when the user asked about the place. Look it up in `comments` to link it. */
   commentId: string | null;
   /** Suggested zoom (3 country … 18 street); null: choose from the markers. */
   zoom: number | null;
};
```

Example for "Hol van Sal Rei?":

```json
{
  "text": "Sal Rei Zöld-foki Köztársaság Boa Vista szigetén van (16,18° É, 22,92° Ny).",
  "maps": [{ "markers": [{ "label": "Sal Rei", "lat": 16.1783, "lon": -22.9161,
                           "address": "Sal Rei, Boa Vista, Zöld-foki Köztársaság", "commentId": null, "zoom": 12 }] }]
}
```

## UI

1. Render the map under the answer text. One marker: centre on it at `zoom` (12 when null). Several: fit the map to all markers.
2. A marker popup shows `label` and `address`; when `commentId` is set, link it to the comment card.
3. Markers are not editable; a place the geocoder could not find simply has no marker (the text says so).
