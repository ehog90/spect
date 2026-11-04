/* eslint-disable */
export default async () => {
    const t = {
        ["./modules/scheduler/entities/backfill-status"]: await import("./modules/scheduler/entities/backfill-status")
    };
    return { "@nestjs/swagger": { "models": [], "controllers": [[import("./health.controller"), { "HealthController": { "live": {}, "ready": {} } }], [import("./modules/disqus-fetcher/controllers/disqus-probe/disqus-probe.controller"), { "DisqusProbeController": { "fetchCopmmentsFromAllWathcedForums": { type: [Object] } } }], [import("./modules/redis-cache/controllers/redis/redis.controller"), { "RedisController": { "deleteCachedComments": { type: [String] }, "getCachedComments": { type: [String] } } }], [import("./modules/scheduler/controllers/backfill/backfill.controller"), { "BackfillController": { "backfillForHours": { type: t["./modules/scheduler/entities/backfill-status"].BackfillStarted }, "getStatus": { type: t["./modules/scheduler/entities/backfill-status"].BackfillCurrentStatus } } }], [import("./modules/scheduler/controllers/comment/comment.controller"), { "CommentController": { "getLiveStreams": {} } }]] } };
};