import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

/**
 * Errors end with a status and an empty body, as in the .NET chat (minimal APIs write no error body): an unknown
 * route is a bare 404, an unexpected error a bare 500.
 */
@Catch()
export class EmptyErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ChatErrors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500) {
      this.logger.error(
        'Request failed',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.status(status).end();
  }
}
