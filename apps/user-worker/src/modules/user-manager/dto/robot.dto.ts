import { ApiProperty } from '@nestjs/swagger';

export class DisqusCredentialDto {
  @ApiProperty({ nullable: true })
  apiKey: string | null;

  @ApiProperty({ nullable: true })
  accessToken: string | null;

  @ApiProperty({ nullable: true })
  secret: string | null;

  @ApiProperty({ nullable: true })
  notes: string | null;
}
