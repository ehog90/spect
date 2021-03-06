import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Cursor,
  getMongoRepository,
  MongoRepository,
  Repository,
} from 'typeorm';
import { User } from '../../entities/users';

@Injectable()
export class DaoService {
  // #region Properties (1)

  private readonly usersMongoRepository: MongoRepository<User>;

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {
    this.usersMongoRepository = getMongoRepository(User);
  }

  // #endregion Constructors (1)

  // #region Public Methods (3)

  public getAllUsersCursored(): Cursor<User> {
    return this.usersMongoRepository.createEntityCursor({});
  }

  public getLastUpdatedUsersCursored(hours = 1): Cursor<User> {
    return this.usersMongoRepository.createEntityCursor({
      lastSeen: { $gte: new Date(Date.now() - 1000 * 60 * 60 * hours) },
    });
  }

  public async getUser(userId: string): Promise<User> {
    return await this.usersRepository.findOne({ userId });
  }

  // #endregion Public Methods (3)
}
