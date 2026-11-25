import { User } from '@ehog90/spect-entities';
import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseBoolPipe,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { CommandBus, ICommand, QueryBus } from '@nestjs/cqrs';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';

import { mapUserToModerationResponse } from '../../../../utils/mappers';
import { UserResponseDto } from '../../dto/user-moderation.dto';
import { ClearUserCustomNameCommand } from '../../commands/clear-user-custom-name.command';
import { ClearUserLabelCommand } from '../../commands/clear-user-label.command';
import { RefreshUserCacheCommand } from '../../commands/refresh-user-cache.command';
import { SetUserBlockedCommand } from '../../commands/set-user-blocked.command';
import { SetUserCustomNameCommand } from '../../commands/set-user-custom-name.command';
import { SetUserFlagbotCommand } from '../../commands/set-user-flagbot.command';
import { SetUserLabelCommand } from '../../commands/set-user-label.command';
import {
  FindFlagbottedUsersQuery,
  FindFlagbottedUsersResult,
} from '../../queries/find-flagbotted-users.query';
import {
  FindUsersByLabelQuery,
  FindUsersByLabelResult,
} from '../../queries/find-users-by-label.query';

const userIdParam = {
  name: 'userId',
  type: String,
  description: 'Disqus user id',
};

@Controller('users')
@ApiTags('User moderation')
export class UserModerationController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Put(':userId/label')
  @ApiOperation({ summary: 'Set the moderation label of a user' })
  @ApiParam(userIdParam)
  @ApiQuery({
    name: 'label',
    required: true,
    type: String,
    description: 'Stored lower-case',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'label query parameter is missing' })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async setLabel(
    @Param('userId') userId: string,
    @Query('label') label: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    if (label === undefined) {
      throw new BadRequestException('Query parameter "label" is required');
    }
    return this.writeUser(res, new SetUserLabelCommand(userId, label));
  }

  @Delete(':userId/label')
  @ApiOperation({ summary: 'Clear the moderation label of a user' })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto, description: 'label is absent' })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async clearLabel(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new ClearUserLabelCommand(userId));
  }

  @Put(':userId/custom-name')
  @ApiOperation({ summary: 'Set the custom display name of a user' })
  @ApiParam(userIdParam)
  @ApiQuery({
    name: 'customName',
    required: true,
    type: String,
    description: 'Stored as sent',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: 'customName query parameter is missing',
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async setCustomName(
    @Param('userId') userId: string,
    @Query('customName') customName: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    if (customName === undefined) {
      throw new BadRequestException('Query parameter "customName" is required');
    }
    return this.writeUser(
      res,
      new SetUserCustomNameCommand(userId, customName),
    );
  }

  @Delete(':userId/custom-name')
  @ApiOperation({ summary: 'Clear the custom display name of a user' })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto, description: 'cn is absent' })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async clearCustomName(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new ClearUserCustomNameCommand(userId));
  }

  @Get('labels/:label')
  @ApiOperation({
    summary: 'List users carrying a label',
    description:
      'Unknown labels return 200 with an empty array. excludedUserId is removed after the database read.',
  })
  @ApiParam({ name: 'label', type: String })
  @ApiQuery({ name: 'excludedUserId', required: false, type: String })
  @ApiQuery({ name: 'includeHourlyStat', required: false, type: Boolean })
  @ApiQuery({ name: 'includeForumActivity', required: false, type: Boolean })
  @ApiQuery({
    name: 'includeBenchmarkHistory',
    required: false,
    type: Boolean,
  })
  @ApiOkResponse({ type: [UserResponseDto] })
  public async findUsersByLabel(
    @Param('label') label: string,
    @Query('excludedUserId') excludedUserId: string | undefined,
    @Query('includeHourlyStat', new DefaultValuePipe(false), ParseBoolPipe)
    includeHourlyStat: boolean,
    @Query('includeForumActivity', new DefaultValuePipe(false), ParseBoolPipe)
    includeForumActivity: boolean,
    @Query(
      'includeBenchmarkHistory',
      new DefaultValuePipe(false),
      ParseBoolPipe,
    )
    includeBenchmarkHistory: boolean,
  ): Promise<UserResponseDto[]> {
    const sections = {
      includeHourlyStat,
      includeForumActivity,
      includeBenchmarkHistory,
    };
    const users: FindUsersByLabelResult = await this.queryBus.execute(
      new FindUsersByLabelQuery(label, sections, excludedUserId),
    );
    return users.map((user) => mapUserToModerationResponse(user, sections));
  }

  @Put(':userId/flagbot')
  @ApiOperation({
    summary: 'Flag a user as a flagbot',
    description:
      'Reactor reports every new comment of the user. Publishes spect:flagbot-changed.',
  })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto, description: 'flagbot is true' })
  @ApiBadRequestResponse({
    description: "Can't change flagbot status for own profile",
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async flagbotUser(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new SetUserFlagbotCommand(userId, true));
  }

  @Delete(':userId/unflagbot')
  @ApiOperation({
    summary: 'Clear the flagbot flag of a user',
    description: 'Publishes spect:flagbot-changed.',
  })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto, description: 'flagbot is false' })
  @ApiBadRequestResponse({
    description: "Can't change flagbot status for own profile",
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async unflagbotUser(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new SetUserFlagbotCommand(userId, false));
  }

  @Get('flagbotted')
  @ApiOperation({
    summary: 'List the user IDs of flagged flagbots',
    description:
      'Returns the userId of every user with the flagbot flag set. Empty when none are flagged.',
  })
  @ApiOkResponse({
    schema: { type: 'array', items: { type: 'string' } },
    description: 'Disqus user ids of flagged users',
  })
  public async findFlagbottedUsers(): Promise<string[]> {
    const userIds: FindFlagbottedUsersResult = await this.queryBus.execute(
      new FindFlagbottedUsersQuery(),
    );
    return userIds;
  }

  @Put(':userId/block')
  @ApiOperation({ summary: 'Mark a user as blocked' })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: "Can't change watch/block status for own profile",
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async blockUser(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new SetUserBlockedCommand(userId, true));
  }

  @Delete(':userId/unblock')
  @ApiOperation({ summary: 'Clear the blocked flag of a user' })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: "Can't change watch/block status for own profile",
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async unblockUser(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new SetUserBlockedCommand(userId, false));
  }

  // Runs the write command, refreshes the user's cache entry, then responds.
  private async writeUser(
    res: Response,
    command: ICommand,
  ): Promise<UserResponseDto | undefined> {
    const user: User | null = await this.commandBus.execute(command);
    if (user) {
      await this.commandBus.execute(
        new RefreshUserCacheCommand(user.userId, user),
      );
    }
    return this.respondWithUser(res, user);
  }

  // A missing user gets 404 with an empty body, as the migration spec requires.
  private respondWithUser(
    res: Response,
    user: User | null,
  ): UserResponseDto | undefined {
    if (!user) {
      res.status(HttpStatus.NOT_FOUND);
      return undefined;
    }
    return mapUserToModerationResponse(user);
  }
}
