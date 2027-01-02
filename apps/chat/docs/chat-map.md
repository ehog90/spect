# Chat — places maps (`placesMaps`)

The chat can answer with a map of the places named in comments. Neither the chat nor the MCP server searches for
places or geocodes anything: the geolocation step of `spect-ai-pipeline` finds and geocodes the places of every
comment when it arrives, and saves them in the comment's `geo` field. A map only says **where the places come from**;
the UI loads them from the backend and draws them.

A `placesMaps` block comes with the answer when the user asks for a map of comments or a user, for **háromszögelés**
("háromszögeld a Présház utolsó 3 óráját", "geolocation", "honnan írnak?"), or where a user was ("hol járt Jinks?").
Claude builds it with the MCP tool `build_places_map`, the way comment lists are built with `build_comment_search`.
Claude never sees the places or the comments, and never reads comments to look for places, not even while it
processes them. There is no tool to geocode an arbitrary place ("Hol van Sal Rei?"): Claude answers those in words,
without a map.

```ts
export type ChatResponse = {
   // …existing fields…
   /** At most 5 blocks, each source once. Empty array when there is no map; read old turns with `?? []`. */
   placesMaps: PlacesMapBlock[];
};

/** Exactly one source is set, in this order of precedence: a thread, a user, the forums of a period. */
export type PlacesMapBlock = {
   /** The places of this thread: `GET /api/threads/{threadId}/places` (all of them). */
   threadId: string | null;
   /** The places of the user's newest comments: `GET /api/comments/by-user/{userId}/places?limit=`. */
   userId: string | null;
   /** The places of these forums in the period: `GET /api/comments/places?hours=&limit=&forumIds=`; empty: every forum. */
   forumIds: string[];
   /** Period of a forum map in hours (1-744); null for a thread or user map. */
   lastHours: number | null;
   /** Most comments with a place to load: user 1-500 (default 50), forums 1-2000 (default 1000); null for a thread. */
   limit: number | null;   /**
    * Only places at least this precise (8 region, 10 city, 14 district, 17 street); 0: every place. Pass it to the
    * endpoint as `minZoom`: the backend keeps only the geocoded, not approximate places with at least that zoom, drops
    * the comments without one, and counts `limit` after it. Older answers lack it: read `?? 0`.
    */
   minZoom: number;
};
```

Example for "Háromszögeld a Présház utolsó 3 óráját":

```json
{
  "text": "A Présház elmúlt 3 órájának helyei a térképen láthatók.",
  "placesMaps": [{ "threadId": null, "userId": null, "forumIds": ["preshaz-1"], "lastHours": 3, "limit": 1000, "minZoom": 0 }]
}
```

## Drawing it

Each endpoint returns the comments with a place, newest first, each with its `geo.places` (label, the geocoded
coordinates and address, `approximate`, `zoom`). The UI draws them with `regor-places-panel`, the map of the thread
page and the cadre sheet: one marker per geocoded place, wearing the author's picture, and the comment opens below
the map when a marker is clicked; the places can be downloaded as KML. A place the pipeline could not geocode has no
marker. The pipeline adds the places a while after a comment arrives, so a fresh comment may not be on the map yet.

Answers saved before this change had a `maps` block with coordinates and a `mapComments` block; the UI no longer
shows them.
