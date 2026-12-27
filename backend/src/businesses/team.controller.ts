import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { TeamChangeDto } from './dto/team.dto';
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
