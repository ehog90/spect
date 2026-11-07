# Changelog

* **2026-11-07-1**: Added `POST /user-manager/check-outdated-users`.
* **2026-11-07-2**: `check-outdated-users` refreshes users less often the longer they have not been seen.
* **2026-11-07-3**: Comment-triggered refresh fetches a user from Disqus at most once every 24 hours. The Redis marker `user-fetched:{userId}` is checked first; on a miss or Redis outage the saved `updated` date decides, so the database is still the source of truth. `update-one-user` now goes through the same fetch path and sets the marker.
  * **Multiple replicas**: the worker can run on several replicas. Data stays correct: the outdated users batch runs on one replica at a time (Redis lock), and `lastSeen` and `kw` writes are atomic. Known limits:
    * The marker is checked and then written, not atomically. Two replicas that both miss it can fetch the same user in the same window (the fetch duration), which calls Disqus twice and pushes two `bh` snapshots. Nothing is lost.
    * The 60-second comment debounce is in memory per replica, so the same user can be scheduled on two replicas.
    * The outdated users lock is released with a plain `DEL`, without checking the owner. If a run outlives its 6-hour TTL, another replica can take the lock and the two runs overlap.
    * While Redis is unavailable, every replica falls back to the `updated` check. This is correct but makes more Disqus calls.
  * A per-user fetch lock would close the first two points. It is not implemented yet.
* **2026-11-07-4**: Date handling uses the Temporal API instead of `moment`, and `moment` is removed as a dependency. No endpoint, request, or response changes. A comment whose `time` is not a valid date now throws during the date conversion, where it previously produced `NaN`.
* **2026-11-07-5**: `@ehog90/spect-entities` is 5.2.0. That version only exports the package root, so all imports use `@ehog90/spect-entities` instead of the `/mongo`, `/user` and `/redis` subpaths. Each successful Disqus fetch sets `bm` to the latest benchmark and appends it to `bh`, which keeps one entry per UTC day: a later save on the same day replaces the earlier entry. The update is a single pipeline write on the document, so replicas don't lose entries.
* **2026-11-07-6**: Fixes the `bh` pipeline update, which failed on every refresh with `Cannot pass an array to query updates unless the updatePipeline option is set`. The option is now passed; MongoDB 4.4 supports this pipeline. The per-day rule now covers the whole array: the save keeps only the latest entry per UTC day, so existing duplicate days are compacted when that user is next saved. Users who are not refreshed keep their old `bh` until then.
