import { readInvoice, ReadInvoiceDto } from './invoice-reader';
import { InvoiceDto } from './dto/invoice.dto';
import { Body, Controller, Post } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { BusinessOwner, businessRoutes } from './business-owner';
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
@Controller(businessRoutes)
@Roles('user', 'admin')
export class InventoryController {
  constructor(private service: InventoryService) {}
  @Post('minimum') minimum(
    @BusinessOwner() owner: string,
    @Body() d: MinimumDto,
  ) {
    return this.service.minimum(owner, d);
  }
  @Post('supply') supply(@BusinessOwner() owner: string, @Body() d: SupplyDto) {
    return this.service.supply(owner, d);
  }
  @Post('receive') receive(
    @BusinessOwner() owner: string,
    @Body() d: SupplyActionDto,
  ) {
    return this.service.receive(owner, d);
  }
  @Post('supplier') supplier(
    @BusinessOwner() owner: string,
    @Body() d: SupplierDto,
  ) {
    return this.service.supplier(owner, d);
  }
  @Post('contact') contact(
    @BusinessOwner() owner: string,
    @Body() d: ContactDto,
  ) {
    return this.service.contact(owner, d);
  }
  @Post('invoice-read') read(@Body() d: ReadInvoiceDto) {
    return readInvoice(d.file);
  }
  @Post('invoice') invoice(
    @BusinessOwner() owner: string,
    @Body() d: InvoiceDto,
  ) {
    return this.service.invoice(owner, d);
  }
  @Post('stock-batch') batch(
    @BusinessOwner() owner: string,
    @Body() d: StockBatchDto,
  ) {
    return this.service.batch(owner, d);
  }
  @Post('counter-cart') counterCart(
    @BusinessOwner() owner: string,
    @Body() d: CounterCartDto,
  ) {
    return this.service.counterCart(owner, d);
  }
  @Post('counter-sale') counterSale(
    @BusinessOwner() owner: string,
    @Body() d: CounterSaleDto,
  ) {
    return this.service.counterSale(owner, d);
  }
  @Post('recount') recount(
    @BusinessOwner() owner: string,
    @Body() d: RecountDto,
  ) {
    return this.service.recount(owner, d);
  }
  @Post('opening') opening(
    @BusinessOwner() owner: string,
    @Body() d: OpeningDto,
  ) {
    return this.service.opening(owner, d);
  }
  @Post('purchase') purchase(
    @BusinessOwner() owner: string,
    @Body() d: PurchaseDto,
  ) {
    return this.service.purchase(owner, d);
  }
  @Post('discard') discard(
    @BusinessOwner() owner: string,
    @Body() d: DiscardDto,
  ) {
    return this.service.discard(owner, d);
  }
  @Post('preview') preview(
    @BusinessOwner() owner: string,
    @Body() d: ProductionDto,
  ) {
    return this.service.start(owner, d);
  }
  @Post('produce') produce(
    @BusinessOwner() owner: string,
    @Body() d: StartDto,
  ) {
    return this.service.start(owner, d);
  }
  @Post('finish') finish(@BusinessOwner() owner: string, @Body() d: FinishDto) {
    return this.service.finish(owner, d);
  }
}
