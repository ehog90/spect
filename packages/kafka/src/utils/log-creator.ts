import { Logger } from '@nestjs/common';
import { logLevel, type logCreator } from 'kafkajs';

// kafkajs logs these at ERROR level, but it recovers from them by rejoining the group.
const SELF_HEALING_GROUP_ERRORS = new Set([
  'The group is rebalancing, so a rejoin is needed', // REBALANCE_IN_PROGRESS
  'The coordinator is not aware of this member', // UNKNOWN_MEMBER_ID
  'Specified group generation id is not valid', // ILLEGAL_GENERATION
  'This is not the correct coordinator for this group', // NOT_COORDINATOR_FOR_GROUP
]);

const LOG_LEVELS: Record<string, logLevel> = {
  nothing: logLevel.NOTHING,
  error: logLevel.ERROR,
  warn: logLevel.WARN,
  info: logLevel.INFO,
  debug: logLevel.DEBUG,
};

/** KAFKA_LOG_LEVEL (nothing, error, warn, info, debug); warn by default. */
export function logLevelFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): logLevel {
  return LOG_LEVELS[env.KAFKA_LOG_LEVEL?.toLowerCase() ?? ''] ?? logLevel.WARN;
}

/** Routes the kafkajs logs to the Nest logger (context "kafkajs"). */
export const nestLogCreator: logCreator = () => {
  const logger = new Logger('kafkajs');
  return ({ level, log }) => {
    const text = log.error ? `${log.message}: ${log.error}` : log.message;

    if (level === logLevel.ERROR && SELF_HEALING_GROUP_ERRORS.has(log.error)) {
      logger.warn(`${text} (rejoining group)`);
      return;
    }

    switch (level) {
      case logLevel.ERROR:
        logger.error(text);
        break;
      case logLevel.WARN:
        logger.warn(text);
        break;
      case logLevel.INFO:
        logger.log(text);
        break;
      case logLevel.DEBUG:
        logger.debug(text);
        break;
    }
  };
};
