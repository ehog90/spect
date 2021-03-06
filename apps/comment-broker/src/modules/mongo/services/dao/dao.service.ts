import { Injectable } from '@nestjs/common';
import { WatchedForum } from '../../entities/watched-forum';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CommentsTtl } from '../../entities/comment';

@Injectable()
export class DaoService {
  constructor(
    @InjectRepository(WatchedForum)
    private watchedForumsRepository: Repository<WatchedForum>,
    @InjectRepository(CommentsTtl)
    private ttlCommentsRepository: Repository<CommentsTtl>,
  ) {}

  public async getAllWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumsRepository.find();
  }

  public async getActiveWatchedForums(): Promise<WatchedForum[]> {
    return await this.watchedForumsRepository.find({ deactivated: false });
  }

  public async getLatestComments(startsFrom: Date): Promise<CommentsTtl[]> {
    return await this.ttlCommentsRepository.find({
      where: {
        comment: { time: { $gt: startsFrom } },
      },
    });
  }
}
