import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  TeamChangeDto,
  TeamInviteDto,
  InvitationIdDto,
  InvitationReplyDto,
} from './dto/team.dto';
import { TeamService } from './team.service';

@Controller('businesses/workspaces')
@Roles('user')
export class TeamController {
  constructor(private service: TeamService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() u: AuthUser) {
    return this.service.workspaces(u.sub);
  }

  @Get('inbox')
  @Header('Cache-Control', 'private, no-store')
  inbox(@CurrentUser() u: AuthUser) {
    return this.service.inbox(u.sub);
  }

  @Post('reply')
  reply(@CurrentUser() u: AuthUser, @Body() d: InvitationReplyDto) {
    return this.service.reply(u.sub, d);
  }

  @Get(':shop/invitations')
  @Header('Cache-Control', 'private, no-store')
  pending(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
  ) {
    return this.service.pending(u.sub, shop);
  }

  @Post(':shop/invitations')
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: 12,
      ttl: 60000,
      getTracker: (request) => (request.user as AuthUser).sub,
    },
  })
  invite(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
    @Body() d: TeamInviteDto,
  ) {
    return this.service.invite(u.sub, shop, d);
  }

  @Post(':shop/cancel')
  cancel(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
    @Body() d: InvitationIdDto,
  ) {
    return this.service.cancel(u.sub, shop, d.id);
  }

  @Get(':shop/orders')
  @Header('Cache-Control', 'private, no-store')
  orders(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
  ) {
    return this.service.agenda(u.sub, shop, 'orders');
  }

  @Get(':shop/production')
  @Header('Cache-Control', 'private, no-store')
  production(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
  ) {
    return this.service.agenda(u.sub, shop, 'production');
  }

  @Get(':shop/team')
  @Header('Cache-Control', 'private, no-store')
  team(@CurrentUser() u: AuthUser, @Param('shop', ParseUUIDPipe) shop: string) {
    return this.service.members(u.sub, shop);
  }

  @Post(':shop/team')
  change(
    @CurrentUser() u: AuthUser,
    @Param('shop', ParseUUIDPipe) shop: string,
    @Body() d: TeamChangeDto,
  ) {
    return this.service.change(u.sub, shop, d);
  }
}
