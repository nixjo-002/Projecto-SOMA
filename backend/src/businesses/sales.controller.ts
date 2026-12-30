import { Body, Controller, Post, Header } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { BusinessOwner, businessRoutes } from './business-owner';
import { SalesService } from './sales.service';
import {
  SaleDto,
  BookDto,
  SalePaymentDto,
  ReceiptDto,
  SaleStatusDto,
} from './dto/sales.dto';

@Controller(businessRoutes)
@Roles('user', 'admin')
export class SalesController {
  constructor(private service: SalesService) {}
  @Post('sale-preview') preview(
    @BusinessOwner() owner: string,
    @Body() d: SaleDto,
  ) {
    return this.service.preview(owner, d.cart);
  }
  @Post('sale-book') book(@BusinessOwner() owner: string, @Body() d: BookDto) {
    return this.service.book(owner, d);
  }
  @Post('sale-payment') payment(
    @BusinessOwner() owner: string,
    @Body() d: SalePaymentDto,
  ) {
    return this.service.payment(owner, d);
  }
  @Post('sale-receipt') @Header('Cache-Control', 'private, no-store') receipt(
    @BusinessOwner() owner: string,
    @Body() d: ReceiptDto,
  ) {
    return this.service.receipt(owner, d);
  }
  @Post('sale-status') status(
    @BusinessOwner() owner: string,
    @Body() d: SaleStatusDto,
  ) {
    return this.service.status(owner, d);
  }
}
