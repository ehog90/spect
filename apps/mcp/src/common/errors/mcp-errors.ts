import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/server';
import { McpExecutionContext } from '@nestjs/mcp';
import { catchError, Observable, of, throwError } from 'rxjs';

/**
 * An error whose message is meant for the client: a tool returns it as its error result, a prompt or resource as a
 * JSON-RPC internal error with the message.
 */
export class McpError extends ProtocolError {
  constructor(message: string) {
    super(ProtocolErrorCode.InternalError, message);
  }
}

/**
 * A bad argument or a missing entity. Like any error that is not an {@link McpError}, the client only learns that
 * the call failed (the .NET server's ArgumentException behaved the same way).
 */
export class ArgumentError extends Error {}

/**
 * Errors of the MCP primitives as the .NET server reported them: an {@link McpError} (or an `HttpException`) with
 * its message, anything else logged and reported without the details: "An error occurred invoking '<name>'." for a
 * tool, "An error occurred." for a prompt or resource.
 */
@Injectable()
export class McpErrorsInterceptor implements NestInterceptor {
  private readonly logger = new Logger('McpServer');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType<string>() !== 'mcp') {
      return next.handle();
    }
    const mcp = McpExecutionContext.create(context);
    const kind = mcp.getKind();
    const name = mcp.getName() ?? '';
    return next.handle().pipe(
      catchError((error: unknown) => {
        const expected =
          error instanceof ProtocolError || error instanceof HttpException;
        if (!expected) {
          this.logger.error(
            `"${name}" threw an unhandled exception.`,
            error instanceof Error ? error.stack : error,
          );
        }
        if (kind !== 'tool') {
          // The .NET server answered failed prompts and resources without naming them.
          return throwError(() =>
            expected ? error : new McpError('An error occurred.'),
          );
        }
        const text = expected
          ? (error as Error).message
          : `An error occurred invoking '${name}'.`;
        return of({ content: [{ type: 'text', text }], isError: true });
      }),
    );
  }
}
