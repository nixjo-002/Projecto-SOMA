import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { BusinessesService } from './businesses.service';
import { OrdersService } from './orders.service';
import {
  OrderDto,
  CustomerDto,
  MoveOrderDto,
  StatusDto,
  CollectionDto,
  PaymentDueDto,
} from './dto/orders.dto';
@Controller('businesses/me')
@Roles('user')
export class OrdersController {
  constructor(
    private service: OrdersService,
    private businesses: BusinessesService,
  ) {}
  @Post('customers') customer(
    @CurrentUser() u: AuthUser,
    @Body() d: CustomerDto,
  ) {
    return this.service.customer(u.sub, d);
  }
  @Post('orders') async order(@CurrentUser() u: AuthUser, @Body() d: OrderDto) {
    const prepared = d.newQuote
      ? await this.businesses.prepareQuote(u.sub, { ...d.newQuote, save: true })
      : undefined;
    return this.service.order(u.sub, d, prepared);
  }
  @Post('reschedule') move(
    @CurrentUser() u: AuthUser,
    @Body() d: MoveOrderDto,
  ) {
    return this.service.move(u.sub, d);
  }
  @Post('status') status(@CurrentUser() u: AuthUser, @Body() d: StatusDto) {
    return this.service.status(u.sub, d);
  }
  @Post('payment-due') paymentDue(
    @CurrentUser() u: AuthUser,
    @Body() d: PaymentDueDto,
  ) {
    return this.service.setPaymentDue(u.sub, d);
  }
  @Post('collections') collection(
    @CurrentUser() u: AuthUser,
    @Body() d: CollectionDto,
  ) {
    return this.service.collection(u.sub, d);
  }
}
