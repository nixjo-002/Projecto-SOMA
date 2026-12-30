import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { EventsService } from './events.service';
import { ecuadorPeriodKey } from '../notifications/fine-utils';
import { GroupAdmin, groupParam } from '../common/group-admin/group-admin.decorator';

@Controller('events')
export class EventsController {
    constructor(private readonly eventsService: EventsService) { }

    @Roles('admin', 'user')
    @Get('security')
    security(@CurrentUser() user: AuthUser) {
        return this.eventsService.security(user.sub);
    }

    @Roles('admin')
    @Get('inbox')
    inbox() {
        return this.eventsService.inbox();
    }

    @Roles('admin')
    @GroupAdmin('read', groupParam('groupId'))
    @Get('group/:groupId')
    async listForGroup(@Param('groupId') groupId: string, @Query('period') period?: string) {
        const resolvedPeriod = period || ecuadorPeriodKey();
        return this.eventsService.listForGroupPeriod(groupId, resolvedPeriod);
    }
}
