import { readInvoice, ReadInvoiceDto } from './invoice-reader';
import { InvoiceDto } from './dto/invoice.dto';
import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import {
  CounterSaleDto,
  CounterCartDto,
  StockBatchDto,
  RecountDto,
  OpeningDto,
  PurchaseDto,
  MinimumDto,
  SupplierDto,
  SupplyDto,
  SupplyActionDto,
  ContactDto,
  DiscardDto,
  ProductionDto,
  StartDto,
  FinishDto,
} from './dto/inventory.dto';
@Controller('businesses/me')
@Roles('user')
export class InventoryController {
  constructor(private service: InventoryService) {}
  @Post('minimum') minimum(@CurrentUser() u: AuthUser, @Body() d: MinimumDto) {
    return this.service.minimum(u.sub, d);
  }
  @Post('supply') supply(@CurrentUser() u: AuthUser, @Body() d: SupplyDto) {
    return this.service.supply(u.sub, d);
  }
  @Post('receive') receive(
    @CurrentUser() u: AuthUser,
    @Body() d: SupplyActionDto,
  ) {
    return this.service.receive(u.sub, d);
  }
  @Post('supplier') supplier(
    @CurrentUser() u: AuthUser,
    @Body() d: SupplierDto,
  ) {
    return this.service.supplier(u.sub, d);
  }
  @Post('contact') contact(@CurrentUser() u: AuthUser, @Body() d: ContactDto) {
    return this.service.contact(u.sub, d);
  }
  @Post('invoice-read') read(@Body() d: ReadInvoiceDto) {
    return readInvoice(d.file);
  }
  @Post('invoice') invoice(@CurrentUser() u: AuthUser, @Body() d: InvoiceDto) {
    return this.service.invoice(u.sub, d);
  }
  @Post('stock-batch') batch(
    @CurrentUser() u: AuthUser,
    @Body() d: StockBatchDto,
  ) {
    return this.service.batch(u.sub, d);
  }
  @Post('counter-cart') counterCart(
    @CurrentUser() u: AuthUser,
    @Body() d: CounterCartDto,
  ) {
    return this.service.counterCart(u.sub, d);
  }
  @Post('counter-sale') counterSale(
    @CurrentUser() u: AuthUser,
    @Body() d: CounterSaleDto,
  ) {
    return this.service.counterSale(u.sub, d);
  }
  @Post('recount') recount(@CurrentUser() u: AuthUser, @Body() d: RecountDto) {
    return this.service.recount(u.sub, d);
  }
  @Post('opening') opening(@CurrentUser() u: AuthUser, @Body() d: OpeningDto) {
    return this.service.opening(u.sub, d);
  }
  @Post('purchase') purchase(
    @CurrentUser() u: AuthUser,
    @Body() d: PurchaseDto,
  ) {
    return this.service.purchase(u.sub, d);
  }
  @Post('discard') discard(@CurrentUser() u: AuthUser, @Body() d: DiscardDto) {
    return this.service.discard(u.sub, d);
  }
  @Post('preview') preview(
    @CurrentUser() u: AuthUser,
    @Body() d: ProductionDto,
  ) {
    return this.service.start(u.sub, d);
  }
  @Post('produce') produce(@CurrentUser() u: AuthUser, @Body() d: StartDto) {
    return this.service.start(u.sub, d);
  }
  @Post('finish') finish(@CurrentUser() u: AuthUser, @Body() d: FinishDto) {
    return this.service.finish(u.sub, d);
  }
}
