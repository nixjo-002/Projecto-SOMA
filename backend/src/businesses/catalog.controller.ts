import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Query,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BusinessOwner, businessRoutes } from './business-owner';
import { CatalogService } from './catalog.service';
import {
  StatsDto,
  VisitDto,
  CampaignCheckDto,
  CouponDto,
  CatalogImageDto,
  CatalogMediaDto,
  CartDto,
  CatalogDto,
  InquiryDto,
  ReviewDto,
} from './dto/catalog.dto';

@Controller(businessRoutes)
@Roles('user', 'admin')
export class CatalogController {
  constructor(private service: CatalogService) {}
  @Get('catalog') settings(@BusinessOwner() owner: string) {
    return this.service.settings(owner);
  }
  @Post('catalog-stats') stats(
    @BusinessOwner() owner: string,
    @Body() d: StatsDto,
  ) {
    return this.service.stats(owner, d.days);
  }
  @Post('catalog-offer') inspect(
    @BusinessOwner() owner: string,
    @Body() d: CampaignCheckDto,
  ) {
    return this.service.inspect(owner, d);
  }
  @Post('catalog-media') media(
    @BusinessOwner() owner: string,
    @Body() d: CatalogMediaDto,
  ) {
    return this.service.media(owner, d);
  }
  @Post('catalog-image') image(
    @BusinessOwner() owner: string,
    @Body() d: CatalogImageDto,
  ) {
    return this.service.image(owner, d.image, d.kind, d.title);
  }
  @Post('catalog') save(@BusinessOwner() owner: string, @Body() d: CatalogDto) {
    return this.service.save(owner, d);
  }
  @Post('review') review(@BusinessOwner() owner: string, @Body() d: ReviewDto) {
    return this.service.review(owner, d);
  }
}

@Controller('catalog/:code')
@Public()
@UseGuards(ThrottlerGuard)
export class StorefrontController {
  constructor(private service: CatalogService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  page(@Param('code', ParseUUIDPipe) code: string) {
    return this.service.storefront(code);
  }
  @Get('by-address')
  @Header('Cache-Control', 'no-store')
  address(@Param('code') slug: string) {
    return this.service.byAddress(slug);
  }
  @Get('photo/:product')
  @Header('Cache-Control', 'no-store')
  async photo(
    @Param('code', ParseUUIDPipe) code: string,
    @Param('product', ParseUUIDPipe) product: string,
    @Query('size') size?: string,
  ) {
    return new StreamableFile(
      await this.service.photo(
        code,
        product,
        size === 'card' || size === 'thumb' ? size : undefined,
      ),
      {
        type: 'image/jpeg',
      },
    );
  }
  @Post('visit') @Throttle({ default: { limit: 90, ttl: 60000 } }) visit(
    @Param('code', ParseUUIDPipe) code: string,
    @Body() d: VisitDto,
  ) {
    return this.service.visit(code, d);
  }
  @Post('coupon') @Throttle({ default: { limit: 10, ttl: 60000 } }) coupon(
    @Param('code', ParseUUIDPipe) code: string,
    @Body() d: CouponDto,
  ) {
    return this.service.coupon(code, d);
  }
  @Post('cart')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  cart(@Param('code', ParseUUIDPipe) code: string, @Body() d: CartDto) {
    return this.service.cart(code, d);
  }
  @Get('track/:tracking')
  @Header('Cache-Control', 'private, no-store')
  track(
    @Param('code', ParseUUIDPipe) code: string,
    @Param('tracking', ParseUUIDPipe) tracking: string,
  ) {
    return this.service.track(code, tracking);
  }
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  submit(@Param('code', ParseUUIDPipe) code: string, @Body() d: InquiryDto) {
    return this.service.submit(code, d);
  }
}
