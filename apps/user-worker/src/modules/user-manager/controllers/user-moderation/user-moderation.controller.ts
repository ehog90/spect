import { User, USER_BLOCK_TYPES } from '@ehog90/spect-entities';
import {
  BadRequestException,
  Body,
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
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { FastifyReply } from 'fastify';

import { parseBlockType } from '../../../../utils/disqus-block-utils';
import { mapUserToModerationResponse } from '../../../../utils/mappers';
import {
  AddUserOtherNameDto,
  UserDisqusBlockResponseDto,
  UserResponseDto,
} from '../../dto/user-moderation.dto';
import { RemoveUserDisqusBlockCommand } from '../../commands/remove-user-disqus-block.command';
import { SetUserDisqusBlockCommand } from '../../commands/set-user-disqus-block.command';
import {
  FindDisqusBlockedUsersQuery,
  FindDisqusBlockedUsersResult,
} from '../../queries/find-disqus-blocked-users.query';
import {
  FindUserDisqusBlockQuery,
  FindUserDisqusBlockResult,
} from '../../queries/find-user-disqus-block.query';
import { AddUserOtherNameCommand } from '../../commands/add-user-other-name.command';
import { RemoveUserOtherNameCommand } from '../../commands/remove-user-other-name.command';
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

const blockTypeQuery = {
  name: 'type',
  enum: USER_BLOCK_TYPES,
  description:
    'SMALL = 1 day, MEDIUM = 1 week, LARGE = 1 month, MEGA = indefinite (case-insensitive)',
};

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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new ClearUserCustomNameCommand(userId));
  }

  @Put(':userId/other-names')
  @ApiOperation({
    summary: 'Add an other name to a user',
    description: 'Adding a name that is already present is a no-op.',
  })
  @ApiParam(userIdParam)
  @ApiBody({ type: AddUserOtherNameDto })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'name is missing from the body' })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async addOtherName(
    @Param('userId') userId: string,
    @Body() body: AddUserOtherNameDto,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    if (typeof body?.name !== 'string' || !body.name) {
      throw new BadRequestException('Body field "name" is required');
    }
    return this.writeUser(res, new AddUserOtherNameCommand(userId, body.name));
  }

  @Delete(':userId/other-names')
  @ApiOperation({ summary: 'Remove an other name from a user' })
  @ApiParam(userIdParam)
  @ApiQuery({ name: 'name', required: true, type: String })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'name query parameter is missing' })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async removeOtherName(
    @Param('userId') userId: string,
    @Query('name') name: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    if (!name) {
      throw new BadRequestException('Query parameter "name" is required');
    }
    return this.writeUser(res, new RemoveUserOtherNameCommand(userId, name));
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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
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
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new SetUserBlockedCommand(userId, false));
  }

  @Put(':userId/disqus-block')
  @ApiOperation({
    summary: 'Disqus-block a user',
    description:
      'Creates or replaces the Disqus block; re-blocking restarts the period. SMALL, MEDIUM and LARGE are lifted automatically on expiry, by exactly one replica. Publishes spect:disqus-block-changed.',
  })
  @ApiParam(userIdParam)
  @ApiQuery({ ...blockTypeQuery, required: true })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: 'type is missing or unknown, or the user is the owner',
  })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async disqusBlockUser(
    @Param('userId') userId: string,
    @Query('type') type: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    const blockType = parseBlockType(type);
    if (!blockType) {
      throw new BadRequestException(
        `Query parameter "type" must be one of ${USER_BLOCK_TYPES.join(', ')}`,
      );
    }
    return this.writeUser(
      res,
      new SetUserDisqusBlockCommand(userId, blockType),
    );
  }

  @Delete(':userId/disqus-block')
  @ApiOperation({
    summary: 'Lift the Disqus block of a user',
    description:
      'Also cancels the scheduled expiry. Publishes spect:disqus-block-changed.',
  })
  @ApiParam(userIdParam)
  @ApiOkResponse({
    type: UserResponseDto,
    description: 'disqusBlocked is null',
  })
  @ApiBadRequestResponse({ description: "Can't Disqus-unblock own profile" })
  @ApiNotFoundResponse({ description: 'User not found (empty body)' })
  public async disqusUnblockUser(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserResponseDto | undefined> {
    return this.writeUser(res, new RemoveUserDisqusBlockCommand(userId));
  }

  @Get(':userId/disqus-block')
  @ApiOperation({ summary: 'Get the Disqus block of a user' })
  @ApiParam(userIdParam)
  @ApiOkResponse({ type: UserDisqusBlockResponseDto })
  @ApiNotFoundResponse({
    description: 'User not found or not Disqus-blocked (empty body)',
  })
  public async findUserDisqusBlock(
    @Param('userId') userId: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ): Promise<UserDisqusBlockResponseDto | undefined> {
    const block: FindUserDisqusBlockResult = await this.queryBus.execute(
      new FindUserDisqusBlockQuery(userId),
    );
    if (!block) {
      res.code(HttpStatus.NOT_FOUND);
      return undefined;
    }
    return block;
  }

  @Get('disqus-blocked')
  @ApiOperation({
    summary: 'List Disqus-blocked users',
    description: 'Newest block first. Optionally filtered by block type.',
  })
  @ApiQuery({ ...blockTypeQuery, required: false })
  @ApiOkResponse({ type: [UserDisqusBlockResponseDto] })
  @ApiBadRequestResponse({ description: 'type is unknown' })
  public async findDisqusBlockedUsers(
    @Query('type') type: string | undefined,
  ): Promise<UserDisqusBlockResponseDto[]> {
    const blockType = type === undefined ? undefined : parseBlockType(type);
    if (type !== undefined && !blockType) {
      throw new BadRequestException(
        `Query parameter "type" must be one of ${USER_BLOCK_TYPES.join(', ')}`,
      );
    }
    const blocks: FindDisqusBlockedUsersResult = await this.queryBus.execute(
      new FindDisqusBlockedUsersQuery(blockType),
    );
    return blocks;
  }

  private async writeUser(
    res: FastifyReply,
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

  private respondWithUser(
    res: FastifyReply,
    user: User | null,
  ): UserResponseDto | undefined {
    if (!user) {
      res.code(HttpStatus.NOT_FOUND);
      return undefined;
    }
    return mapUserToModerationResponse(user);
  }
}
