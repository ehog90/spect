import { ApiProperty } from '@nestjs/swagger';

export class LiveStreamInfoDto {
  @ApiProperty()
  threadId: string;

  @ApiProperty()
  forum: string;

  @ApiProperty()
  lastMessage: Date;
}

export class LiveStreamsResponseDto {
  @ApiProperty()
  count: number;

  @ApiProperty({ type: [LiveStreamInfoDto] })
  threads: LiveStreamInfoDto[];
}
