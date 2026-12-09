import { UserBlockType } from '@ehog90/spect-entities';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AddUserOtherNameDto {
  @ApiProperty({
    description: 'Name to add; duplicates are ignored case-insensitively',
  })
  name: string;
}

export class UserNamesDto {
  @ApiProperty({ description: 'Last known display name' })
  d: string;

  @ApiProperty({ description: 'Last known username' })
  u: string;
}

export class UserBenchmarkDto {
  @ApiProperty({ type: String, format: 'date-time' })
  at: Date;

  @ApiPropertyOptional()
  reputation?: number;

  @ApiPropertyOptional()
  label?: string;

  @ApiPropertyOptional()
  likes?: number;

  @ApiPropertyOptional()
  posts?: number;
}

export class DisqusBlockDto {
  @ApiProperty({
    enum: ['SMALL', 'MEDIUM', 'LARGE', 'MEGA'],
    description:
      'SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite',
  })
  type: UserBlockType;

  @ApiProperty({ type: String, format: 'date-time' })
  since: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'null for MEGA blocks',
  })
  until: Date | null;
}

export class UserDisqusBlockResponseDto {
  @ApiProperty()
  userId: string;

  @ApiProperty({ type: DisqusBlockDto })
  disqusBlocked: DisqusBlockDto;
}

export class UserResponseDto {
  @ApiProperty()
  userId: string;

  @ApiProperty({ type: UserNamesDto })
  names: UserNamesDto;

  @ApiProperty({ enum: ['ALIVE', 'DELETED'] })
  status: 'ALIVE' | 'DELETED';

  @ApiProperty({ type: String, format: 'date-time' })
  updated: Date;

  @ApiProperty()
  blocked: boolean;

  @ApiProperty()
  flagbot: boolean;

  @ApiProperty({
    type: DisqusBlockDto,
    nullable: true,
    description: 'null when the user is not Disqus-blocked',
  })
  disqusBlocked: DisqusBlockDto | null;

  @ApiPropertyOptional({ description: 'Moderation label, lower-case' })
  label?: string;

  @ApiPropertyOptional({ description: 'Custom display name' })
  cn?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Other known names of the user',
  })
  otherNames?: string[];

  @ApiProperty()
  about: string;

  @ApiProperty({ type: String, format: 'date-time' })
  joinDate: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  lastSeen: Date;

  @ApiProperty({ type: UserBenchmarkDto, nullable: true })
  benchmark: UserBenchmarkDto | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Only when includeHourlyStat=true',
  })
  hourlyStatistics?: object;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Only when includeForumActivity=true',
  })
  activityByForum?: object;

  @ApiPropertyOptional({
    type: [UserBenchmarkDto],
    description: 'Only when includeBenchmarkHistory=true',
  })
  benchmarkHistory?: UserBenchmarkDto[];
}
