import {
  Body,
  Param,
  ParseUUIDPipe,
  Controller,
  Get,
  Post,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import {
  InstructionsDto,
  PriceDto,
  ReviewDto,
  RenewalDto,
  SubscriptionDto,
} from './dto/subscription.dto';
import { SubscriptionsService } from './subscriptions.service';

@Controller('subscriptions')
@Roles('admin')
export class SubscriptionsController {
  constructor(private service: SubscriptionsService) {}
  @Get() list() {
    return this.service.list();
  }
  @Post('instructions') instructions(
    @CurrentUser() u: AuthUser,
    @Body() d: InstructionsDto,
  ) {
    return this.service.updateInstructions(u.sub, d);
  }
  @Post('plan') plan(@CurrentUser() u: AuthUser, @Body() d: PriceDto) {
    return this.service.price(d, u.sub);
  }
  @Post() record(@CurrentUser() u: AuthUser, @Body() d: SubscriptionDto) {
    return this.service.record(u.sub, d);
  }

  @Get('me') @Roles('user') mine(@CurrentUser() u: AuthUser) {
    return this.service.mine(u.sub);
  }
  @Post('me') @Roles('user') submit(
    @CurrentUser() u: AuthUser,
    @Body() d: RenewalDto,
  ) {
    return this.service.submit(u.sub, d);
  }
  @Get('proof/:id') proof(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.proof(id);
  }
  @Post('review') review(@CurrentUser() u: AuthUser, @Body() d: ReviewDto) {
    return this.service.review(u.sub, d);
  }
}
