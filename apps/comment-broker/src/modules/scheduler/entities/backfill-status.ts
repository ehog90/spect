import { ApiProperty } from '@nestjs/swagger';

export class BackfillStatusForForum {
  @ApiProperty()
  forumId: string;
  @ApiProperty()
  count: number;

  constructor(forumId: string, count: number) {
    this.forumId = forumId;
    this.count = count;
  }
}

export class BackfillStatus {
  @ApiProperty()
  backfilled: BackfillStatusForForum[];
  @ApiProperty()
  startTime: Date;
  @ApiProperty()
  earliestTime: Date;

  constructor(
    backfilled: BackfillStatusForForum[],
    startTime: Date,
    earliestTime: Date,
  ) {
    this.backfilled = backfilled
      .filter((bf) => !!bf.count)
      .sort((a, b) => b.count - a.count);
    this.startTime = startTime;
    this.earliestTime = earliestTime;
  }
}
