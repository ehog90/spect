import { Robot } from '@ehog90/spect-entities';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { AddRobotCommand } from '../../commands/add-robot.command';
import { RemoveRobotCommand } from '../../commands/remove-robot.command';
import { DisqusCredentialDto } from '../../dto/robot.dto';
import { FindRobotsQuery } from '../../queries/find-robots.query';

// The stored access token is kept in the `at` field.
function mapRobotToCredential(robot: Robot): DisqusCredentialDto {
  return {
    apiKey: robot.apiKey,
    accessToken: robot.at,
    secret: robot.secret,
    notes: robot.notes,
  };
}

@Controller('robots')
@ApiTags('Robots')
export class RobotController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List the robots',
    description:
      'Returns the Disqus credentials of every robot, including accessToken and secret. No authentication: restrict access at the network or gateway level.',
  })
  @ApiOkResponse({ type: [DisqusCredentialDto] })
  public async findRobots(): Promise<DisqusCredentialDto[]> {
    const robots: Robot[] = await this.queryBus.execute(new FindRobotsQuery());
    return robots.map(mapRobotToCredential);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Add a robot',
    description:
      'Inserted even when apiKey already exists. Omitted parameters are stored as null. Credentials in the query string can appear in proxy and access logs. The reactor uses the robot after its next reload (up to 10 minutes).',
  })
  @ApiQuery({ name: 'apiKey', required: false, type: String })
  @ApiQuery({ name: 'accessToken', required: false, type: String })
  @ApiQuery({ name: 'secret', required: false, type: String })
  @ApiQuery({ name: 'notes', required: false, type: String })
  @ApiNoContentResponse({ description: 'Robot inserted' })
  public async addRobot(
    @Query('apiKey') apiKey: string | undefined,
    @Query('accessToken') accessToken: string | undefined,
    @Query('secret') secret: string | undefined,
    @Query('notes') notes: string | undefined,
  ): Promise<void> {
    await this.commandBus.execute(
      new AddRobotCommand(
        apiKey ?? null,
        accessToken ?? null,
        secret ?? null,
        notes ?? null,
      ),
    );
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a robot',
    description:
      'Deletes one robot document with this apiKey. Returns 204 even when none matches. The reactor drops the robot after its next reload (up to 10 minutes).',
  })
  @ApiQuery({ name: 'apiKey', required: true, type: String })
  @ApiNoContentResponse({ description: 'Removed, or no robot had this apiKey' })
  public async removeRobot(
    @Query('apiKey') apiKey: string | undefined,
  ): Promise<void> {
    await this.commandBus.execute(new RemoveRobotCommand(apiKey ?? null));
  }
}
