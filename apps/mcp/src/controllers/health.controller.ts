import { Controller, Get, Header } from '@nestjs/common';

@Controller('health')
export class HealthController {
  /** The same body as the .NET server: the JSON string "ready". */
  @Get('ready')
  @Header('Content-Type', 'application/json; charset=utf-8')
  ready(): string {
    return JSON.stringify('ready');
  }
}
