/* eslint-disable */
export default async () => {
    const t = {};
    return { "@nestjs/swagger": { "models": [], "controllers": [[import("./health.controller"), { "HealthController": { "live": {}, "ready": {} } }], [import("./modules/user-manager/controllers/cache/cache.controller"), { "CacheController": { "findAll": {}, "getUser": { type: Object }, "triggerFullReload": {}, "triggerPartialReload": {}, "wipeUserCache": {} } }], [import("./modules/user-manager/controllers/user-manager/user-manager.controller"), { "UserManagerController": { "getUserStatusFromDisqus": {}, "updateOneUser": {}, "triggerOutdatedUsersCheck": {} } }]] } };
};