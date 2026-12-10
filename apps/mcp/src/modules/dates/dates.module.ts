import { Module } from '@nestjs/common';

import { DateTools } from './tools/date.tools';

/** format_date: .NET date formatting with culture data. */
@Module({
  providers: [DateTools],
})
export class DatesModule {}
