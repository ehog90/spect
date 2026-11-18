/* eslint-disable */
export default async () => {
    const t = {};
    return { "@nestjs/swagger": { "models": [], "controllers": [[import("./health.controller"), { "HealthController": { "live": {}, "ready": {} } }], [import("./modules/user-manager/controllers/user/user.controller"), { "UserController": { "searchUsers": {}, "getUsers": { type: Object }, "rebuildFullCache": {}, "rebuildCacheForLastHours": {}, "wipeUserCache": {} } }], [import("./modules/user-manager/controllers/user-manager/user-manager.controller"), { "UserManagerController": { "getUserStatusFromDisqus": {}, "updateOneUser": {} } }]] } };
};