import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  listNotificationsQuerySchema,
  type NotificationListDto,
  type NotificationPreferenceDto,
  updateNotificationPreferencesSchema,
} from '@financepilot/contracts';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type z } from 'zod';
import { type AuthenticatedUser, CurrentUser } from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { NotificationsService } from './notifications.service';

/** Notifications de l'utilisateur connecté, toutes organisations confondues. */
@ApiTags('Notifications')
@Controller({ path: 'notifications', version: '1' })
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Notifications, de la plus récente à la plus ancienne' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodPipe(listNotificationsQuerySchema))
    query: z.output<typeof listNotificationsQuerySchema>,
  ): Promise<NotificationListDto> {
    return this.notifications.list(user.userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Nombre de notifications non lues' })
  async unreadCount(@CurrentUser() user: AuthenticatedUser): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(user.userId) };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Tout marquer comme lu' })
  readAll(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    return this.notifications.markAllRead(user.userId);
  }

  @Post(':notificationId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marquer une notification comme lue' })
  read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ): Promise<void> {
    return this.notifications.markRead(user.userId, notificationId);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Notifications reçues par email' })
  preferences(@CurrentUser() user: AuthenticatedUser): Promise<NotificationPreferenceDto[]> {
    return this.notifications.preferences(user.userId);
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Choisir les notifications reçues par email' })
  @ApiBody({ schema: zodToOpenApi(updateNotificationPreferencesSchema, 'input') })
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(updateNotificationPreferencesSchema))
    body: z.output<typeof updateNotificationPreferencesSchema>,
  ): Promise<NotificationPreferenceDto[]> {
    return this.notifications.updatePreferences(user.userId, body.preferences);
  }
}
