import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { BusinessOwner, businessRoutes } from './business-owner';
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
@Controller(businessRoutes)
@Roles('user', 'admin')
export class OrdersController {
  constructor(
    private service: OrdersService,
    private businesses: BusinessesService,
  ) {}
  @Post('customers') customer(
    @BusinessOwner() owner: string,
    @Body() d: CustomerDto,
  ) {
    return this.service.customer(owner, d);
  }
  @Post('orders') async order(
    @BusinessOwner() owner: string,
    @Body() d: OrderDto,
  ) {
    const prepared = d.newQuote
      ? await this.businesses.prepareQuote(owner, { ...d.newQuote, save: true })
      : undefined;
    return this.service.order(owner, d, prepared);
  }
  @Post('reschedule') move(
    @BusinessOwner() owner: string,
    @Body() d: MoveOrderDto,
  ) {
    return this.service.move(owner, d);
  }
  @Post('status') status(@BusinessOwner() owner: string, @Body() d: StatusDto) {
    return this.service.status(owner, d);
  }
  @Post('payment-due') paymentDue(
    @BusinessOwner() owner: string,
    @Body() d: PaymentDueDto,
  ) {
    return this.service.setPaymentDue(owner, d);
  }
  @Post('collections') collection(
    @BusinessOwner() owner: string,
    @Body() d: CollectionDto,
  ) {
    return this.service.collection(owner, d);
  }
}
