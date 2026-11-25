/* eslint-disable */
export default async () => {
  const t = {
    ['./modules/user-manager/dto/user-moderation.dto']:
      await import('./modules/user-manager/dto/user-moderation.dto'),
  };
  return {
    '@nestjs/swagger': {
      models: [
        [
          import('./modules/user-manager/dto/robot.dto'),
          {
            DisqusCredentialDto: {
              apiKey: { required: true, type: () => String, nullable: true },
              accessToken: {
                required: true,
                type: () => String,
                nullable: true,
              },
              secret: { required: true, type: () => String, nullable: true },
              notes: { required: true, type: () => String, nullable: true },
            },
          },
        ],
        [
          import('./modules/user-manager/dto/user-moderation.dto'),
          {
            UserNamesDto: {
              d: { required: true, type: () => String },
              u: { required: true, type: () => String },
            },
            UserBenchmarkDto: {
              at: { required: true, type: () => Date },
              reputation: { required: false, type: () => Number },
              label: { required: false, type: () => String },
              likes: { required: false, type: () => Number },
              posts: { required: false, type: () => Number },
            },
            UserResponseDto: {
              userId: { required: true, type: () => String },
              names: {
                required: true,
                type: () =>
                  t['./modules/user-manager/dto/user-moderation.dto']
                    .UserNamesDto,
              },
              status: { required: true, enum: ['DELETED', 'ALIVE'] },
              updated: { required: true, type: () => Date },
              blocked: { required: true, type: () => Boolean },
              flagbot: { required: true, type: () => Boolean },
              label: { required: false, type: () => String },
              cn: { required: false, type: () => String },
              about: { required: true, type: () => String },
              joinDate: { required: true, type: () => Date },
              lastSeen: { required: true, type: () => Date },
              benchmark: {
                required: true,
                type: () =>
                  t['./modules/user-manager/dto/user-moderation.dto']
                    .UserBenchmarkDto,
                nullable: true,
              },
              hourlyStatistics: { required: false, type: () => Object },
              activityByForum: { required: false, type: () => Object },
              benchmarkHistory: {
                required: false,
                type: () => [
                  t['./modules/user-manager/dto/user-moderation.dto']
                    .UserBenchmarkDto,
                ],
              },
            },
          },
        ],
      ],
      controllers: [
        [
          import('./health.controller'),
          { HealthController: { live: {}, ready: {} } },
        ],
        [
          import('./modules/user-manager/controllers/robot/robot.controller'),
          {
            RobotController: {
              findRobots: {
                type: [
                  t['./modules/user-manager/dto/robot.dto'].DisqusCredentialDto,
                ],
              },
              addRobot: {},
              removeRobot: {},
            },
          },
        ],
        [
          import('./modules/user-manager/controllers/user-manager/user-manager.controller'),
          {
            UserManagerController: {
              getUserStatusFromDisqus: {},
              updateOneUser: {},
            },
          },
        ],
        [
          import('./modules/user-manager/controllers/user/user.controller'),
          {
            UserController: {
              searchUsers: { type: [Object] },
              getUsers: { type: [Object] },
              rebuildFullCache: {},
              rebuildCacheForLastHours: {},
              wipeUserCache: {},
            },
          },
        ],
        [
          import('./modules/user-manager/controllers/user-moderation/user-moderation.controller'),
          {
            UserModerationController: {
              setLabel: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              clearLabel: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              setCustomName: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              clearCustomName: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              findUsersByLabel: {
                type: [
                  t['./modules/user-manager/dto/user-moderation.dto']
                    .UserResponseDto,
                ],
              },
              flagbotUser: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              unflagbotUser: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              findFlagbottedUsers: { type: [String] },
              blockUser: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
              unblockUser: {
                type: t['./modules/user-manager/dto/user-moderation.dto']
                  .UserResponseDto,
              },
            },
          },
        ],
      ],
    },
  };
};
