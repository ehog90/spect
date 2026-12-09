# Chat — map (`maps`)

The chat can answer with a map. A `maps` block comes with the answer when

- the user asks where a place is ("Hol van Sal Rei?", "Hol van a Beller Imre utca Budapesten?"): always, with the best match (or the first two or three when the name is ambiguous), or
- the user asks for **háromszögelés** ("háromszögeld a Présház kommentjeit") or asks Claude to analyse comments, and they mention where someone was or is ("ma a Bakács téren voltam Budapesten", "a Lánchídnál vagyok"): one marker per place, with the `commentId` and `userId` of the comment.

A place for a direct question is geocoded by Claude with the MCP tool `geocode_place` (Photon first, with OpenStreetMap Nominatim as the fallback when Photon fails or finds nothing; cached) and Claude passes only the coordinates it got from there.

## Háromszögelés (`locate_places`)

The places of comments are found on the server, not by Claude, so no ID or coordinate passes through the model:

1. The chat tool `locate_places` (`forumId`, and `lastHours`, `lastThread` or `limit`) reads the comments of the forum.
2. A separate model call (`CHAT_PLACE_MODEL`, default the chat model) extracts the places as JSON: `commentId`, the geocoder query, a label, a country code and a zoom. Besides streets, squares, settlements, regions and countries it takes monuments, sights, bridges, mountains, stations and other well-known places named on their own ("a Lánchídnál", "Hősök tere"), and adds their city or country from its own knowledge ("Lánchíd, Budapest"). Invented `commentId`s and duplicates are dropped.
3. `geocode_places` finds the coordinates (10 places per call, in parallel; Nominatim, one request per second, only for the places Photon does not find).
4. Each marker gets its `commentId` and `userId` from the comment, and the answer's `maps` block carries them.

Claude only gets the counts (`comments`, `located`, `notFound`) and writes one short sentence. A place the geocoder cannot find has no marker. At most 20 markers are returned. The chat loads nothing more: **the UI draws the map** from the block (for example with Leaflet and OSM tiles; attribution "© OpenStreetMap contributors" is required).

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
   /** Disqus ID of the comment that mentions the place; null when the user asked about the place. The answer does not carry the comment: load it with `POST /api/comments/by-ids`, see comments-by-ids.md. */
   commentId: string | null;
   /** Disqus user ID of the comment's author; null together with `commentId`. Load the user with `GET /api/users/{userId}` when you need more than the comment's author fields. */
   userId: string | null;
   /** True when the marker is only an approximation of a vague area or direction (for example "Szaharától délre", shown by the Sahel). Draw it as a circle or a faded marker. `false` for exact places. */
   approximate: boolean;
   /** Suggested zoom (3 country … 18 street); null: choose from the markers. */
   zoom: number | null;
};
```

Example for "Hol van Sal Rei?":

```json
{
  "text": "Sal Rei Zöld-foki Köztársaság Boa Vista szigetén van (16,18° É, 22,92° Ny).",
  "maps": [{ "markers": [{ "label": "Sal Rei", "lat": 16.1783, "lon": -22.9161,
                           "address": "Sal Rei, Boa Vista, Zöld-foki Köztársaság", "commentId": null, "userId": null, "approximate": false, "zoom": 12 }] }]
}
```

## Comments of the places (`mapComments`)

The comments that name the places are not in the answer: `comments` and `users` never contain them, and the text does
not quote, summarise or list them or the places. The answer has a `mapComments` block with their IDs instead, and the
UI downloads the comments with [`POST /api/comments/by-ids`](comments-by-ids.md) (up to 1000 IDs in one request):

```ts
export type MapCommentsBlock = {
   /** Disqus comment IDs (DisqusId) of the comments of the markers, in marker order, each once. */
   commentIds: string[];
};
```

```ts
const ids = response.mapComments?.[0]?.commentIds ?? [];
const comments = ids.length ? await firstValueFrom(http.post<Comment[]>('/api/comments/by-ids', { commentIds: ids })) : [];
const byId = new Map(comments.map(c => [c.commentBody.disqusId, c]));
// marker.commentId -> byId.get(marker.commentId)
```

`mapComments` is `[]` for a map with no comment (a direct "Hol van …?" question) and for answers without a map. Every
marker with a `commentId` has its ID in the block, so `marker.commentId` finds its comment in `byId`.

The loaded comment has its author (`commentBody.author`: user ID, display name, username), so the marker popup can show
who wrote it and the text. `marker.userId` is the author's Disqus ID, taken from the comment by the chat, so it is set
whenever `commentId` is. It is `null` with `commentId` for a direct "Hol van …?" question. Older turns have the
comments in `comments` and `users` instead and no `mapComments`.

The text of the answer is one short sentence (how many places were found, and which were not); the places themselves
are on the map, so the text does not describe them.

## UI

1. Render the map under the answer text. One marker: centre on it at `zoom` (12 when null). Several: fit the map to all markers.
2. A marker popup shows `label` and `address`; when `commentId` is set, show the loaded comment (author and text) from `byId.get(marker.commentId)`.
3. An `approximate` marker stands for an area, not a point: draw it as a translucent circle (radius from the zoom) or a faded marker, and label it as approximate. Older turns lack the field: read `marker.approximate ?? false`.
4. Markers are not editable; a place the geocoder could not find simply has no marker (the text says so).
