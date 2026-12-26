import { Body, Controller, Get, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { PlanDto, SubscriptionDto } from './dto/subscription.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller('subscriptions')
@Roles('admin')
export class SubscriptionsController {
  constructor(private service: SubscriptionsService) {}
  @Get() list() {
    return this.service.list();
  }
  @Post('plan') plan(@Body() d: PlanDto) {
    return this.service.price(d);
  }
  @Post() record(@CurrentUser() u: AuthUser, @Body() d: SubscriptionDto) {
    return this.service.record(u.sub, d);
  }
}
