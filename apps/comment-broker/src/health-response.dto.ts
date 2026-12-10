import { ApiProperty } from '@nestjs/swagger';

export class HealthDependenciesDto {
  @ApiProperty({ enum: ['up', 'down'] })
  redis: 'up' | 'down';

  @ApiProperty({ enum: ['up', 'down'] })
  mongo: 'up' | 'down';

  @ApiProperty({ enum: ['up', 'down'] })
  kafka: 'up' | 'down';
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'unavailable'] })
  status: 'ok' | 'unavailable';

  @ApiProperty({ type: HealthDependenciesDto })
  dependencies: HealthDependenciesDto;
}

export class LiveResponseDto {
  @ApiProperty({ example: 'ok' })
  status: string;
}
