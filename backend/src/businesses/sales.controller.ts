import { Body, Controller, Post, Header } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { SalesService } from './sales.service';
import {
  SaleDto,
  BookDto,
  SalePaymentDto,
  ReceiptDto,
  SaleStatusDto,
} from './dto/sales.dto';

@Controller('businesses/me')
@Roles('user')
export class SalesController {
  constructor(private service: SalesService) {}
  @Post('sale-preview') preview(
    @CurrentUser() u: AuthUser,
    @Body() d: SaleDto,
  ) {
    return this.service.preview(u.sub, d.cart);
  }
  @Post('sale-book') book(@CurrentUser() u: AuthUser, @Body() d: BookDto) {
    return this.service.book(u.sub, d);
  }
  @Post('sale-payment') payment(
    @CurrentUser() u: AuthUser,
    @Body() d: SalePaymentDto,
  ) {
    return this.service.payment(u.sub, d);
  }
  @Post('sale-receipt') @Header('Cache-Control', 'private, no-store') receipt(
    @CurrentUser() u: AuthUser,
    @Body() d: ReceiptDto,
  ) {
    return this.service.receipt(u.sub, d);
  }
  @Post('sale-status') status(
    @CurrentUser() u: AuthUser,
    @Body() d: SaleStatusDto,
  ) {
    return this.service.status(u.sub, d);
  }
}
