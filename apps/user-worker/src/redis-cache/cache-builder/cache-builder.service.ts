import { UserData, UserDataDocument } from './../schemas/user-data.schema';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createClient, RedisClient } from 'redis';
import * as lodash from 'lodash';
import { tokenizeKeywords } from 'src/utils/string-utils';
import { promisify } from 'util';

@Injectable()
export class CacheBuilderService {
  private _timer: NodeJS.Timer;
  private readonly logger = new Logger(CacheBuilderService.name);
  public readonly redisClient: RedisClient;
  public getAsync: (string) => Promise<string[]>;
  public smembersAsync: (string) => Promise<string[]>;
  public readonly prefix = 'spectkeyword_';

  constructor(
    @InjectModel(UserData.name) private userDataModel: Model<UserDataDocument>,
  ) {
    this._timer = setInterval(this.onCacheRebuild.bind(this), 1000 * 1000);
    this.onCacheRebuild();
    this.redisClient = createClient({
      host: 'redis',
      prefix: this.prefix,
      db: 421,
    });
    this.getAsync = promisify(this.redisClient.keys).bind(this.redisClient);
    this.smembersAsync = promisify(this.redisClient.smembers).bind(
      this.redisClient,
    );
    this.redisClient.on('error', this.onRedisError.bind(this));
  }

  private async onCacheRebuild() {
    this.logger.log('Updating cache...');
    const usersCursor = this.userDataModel.find().cursor();
    for (
      let user = await usersCursor.next();
      user != null;
      user = await usersCursor.next()
    ) {
      const keywords = user.kw
        .map((kw) => tokenizeKeywords(kw))
        .reduce((prev, curr) => [...prev, ...curr], [])
        .filter((kw) => kw.length > 0);
      for (const kw of keywords) {
        try {
          this.redisClient.sadd(kw, user.userId);
        } catch (e) {
          this.logger.log('Redis sadd error: ' + e);
        }
      }
    }
    this.logger.log('Cache updated.');
  }

  private onRedisError(error) {
    this.logger.log('Redis error: ' + error);
  }

  public async searchForKeys(searchString: string): Promise<string[]> {
    const tokens = tokenizeKeywords(searchString);
    const keys = [];

    for (const token of tokens) {
      const keysForToken = await this.getAsync(`${this.prefix}${token}*`);
      keys.push(...keysForToken);
    }
    return lodash.uniq(keys);
  }

  public async searchForUsers(
    searchString: string,
  ): Promise<{ keys: string[]; userIds: string[] }> {
    const keys = await this.searchForKeys(searchString);
    const userIds = [];
    for (const key of keys) {
      const correctKey = key.substr(this.prefix.length);
      this.logger.log(correctKey);
      const usersForKey = await this.smembersAsync(correctKey);
      userIds.push(...usersForKey);
    }
    return { userIds: lodash.uniq(userIds), keys };
  }
}
