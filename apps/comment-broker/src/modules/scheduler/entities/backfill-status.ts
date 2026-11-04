import { ApiProperty } from '@nestjs/swagger';

import {
  BackfillProgressForum,
  BackfillProgressMessage,
  BackfillProgressStatus,
} from '../../kafka/services/kafka-producer/kafka-producer.service';

export class BackfillStarted {
  @ApiProperty()
  backfillId: string;
  @ApiProperty()
  startTime: Date;
  @ApiProperty()
  earliestTime: Date;

  constructor(backfillId: string, startTime: Date, earliestTime: Date) {
    this.backfillId = backfillId;
    this.startTime = startTime;
    this.earliestTime = earliestTime;
  }
}

export class BackfillProgressForumDto implements BackfillProgressForum {
  @ApiProperty()
  forumId: string;
  @ApiProperty()
  count: number;
  @ApiProperty()
  completed: boolean;
}

export class BackfillProgressDto implements BackfillProgressMessage {
  @ApiProperty()
  backfillId: string;
  @ApiProperty({ enum: ['started', 'in_progress', 'completed', 'failed'] })
  status: BackfillProgressStatus;
  @ApiProperty()
  hours: number;
  @ApiProperty()
  startedAt: string;
  @ApiProperty()
  earliestTime: string;
  @ApiProperty()
  updatedAt: string;
  @ApiProperty({ nullable: true, type: String })
  finishedAt: string | null;
  @ApiProperty()
  forumsTotal: number;
  @ApiProperty()
  forumsCompleted: number;
  @ApiProperty()
  totalComments: number;
  @ApiProperty({ type: [BackfillProgressForumDto] })
  forums: BackfillProgressForumDto[];
  @ApiProperty({ nullable: true, type: String })
  error: string | null;
}

export class BackfillCurrentStatus {
  @ApiProperty()
  running: boolean;
  @ApiProperty({ nullable: true, type: BackfillProgressDto })
  progress: BackfillProgressDto | null;
}
