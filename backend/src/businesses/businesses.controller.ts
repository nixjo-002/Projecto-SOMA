import { CostDefaultsDto } from './dto/cost-defaults.dto';
import { CashDto, LinkExpenseDto } from './dto/cash.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { BusinessOptionsDto } from './dto/inventory.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { BusinessOwner, businessRoutes } from './business-owner';
import { BusinessesService } from './businesses.service';
import {
  PanelIdentityDto,
  CreateBusinessDto,
  OfferDto,
  RecipeDto,
  ProductDto,
  LinkDto,
  QuoteDto,
  AmendOrderDto,
} from './dto/business.dto';

@Controller(businessRoutes)
@Roles('user', 'admin')
export class BusinessesController {
  constructor(private service: BusinessesService) {}
  @Post('identity') identity(
    @BusinessOwner() owner: string,
    @Body() d: PanelIdentityDto,
  ) {
    return this.service.identity(owner, d);
  }
  @Post('amend') amend(
    @BusinessOwner() owner: string,
    @Body() d: AmendOrderDto,
  ) {
    return this.service.amend(owner, d);
  }
  @Post('options') options(
    @BusinessOwner() owner: string,
    @Body() d: BusinessOptionsDto,
  ) {
    return this.service.options(owner, d);
  }
  @Get() dashboard(@BusinessOwner() owner: string) {
    return this.service.dashboard(owner);
  }
  @Get('insights/:month') insights(
    @BusinessOwner() owner: string,
    @Param('month') month: string,
  ) {
    return this.service.insights(owner, month);
  }
  @Get('quotes/:before')
  earlierQuotes(
    @BusinessOwner() owner: string,
    @Param('before', ParseUUIDPipe) before: string,
  ) {
    return this.service.earlierQuotes(owner, before);
  }
  @Get('summary') async summary(@BusinessOwner() owner: string) {
    return { shop: await this.service.summary(owner) };
  }
  @Post() create(
    @BusinessOwner() owner: string,
    @Body() dto: CreateBusinessDto,
  ) {
    return this.service.create(owner, dto.name, dto.activity);
  }
  @Post('cost-defaults') defaults(
    @BusinessOwner() owner: string,
    @Body() dto: CostDefaultsDto,
  ) {
    return this.service.saveDefaults(owner, dto);
  }
  @Post('link-expense')
  linkExpense(@BusinessOwner() owner: string, @Body() dto: LinkExpenseDto) {
    return this.service.linkExpense(owner, dto);
  }
  @Post('cash') cash(@BusinessOwner() owner: string, @Body() dto: CashDto) {
    return this.service.cash(owner, dto);
  }
  @Post('offers') offer(@BusinessOwner() owner: string, @Body() dto: OfferDto) {
    return this.service.offer(owner, dto);
  }
  @Post('recipes/preview') previewRecipe(
    @BusinessOwner() owner: string,
    @Body() dto: RecipeDto,
  ) {
    return this.service.previewRecipe(owner, dto);
  }
  @Post('recipes') recipe(
    @BusinessOwner() owner: string,
    @Body() dto: RecipeDto,
  ) {
    return this.service.recipe(owner, dto);
  }
  @Post('products') product(
    @BusinessOwner() owner: string,
    @Body() dto: ProductDto,
  ) {
    return this.service.product(owner, dto);
  }
  @Get('recipes/:id/thumbnail') recipesThumbnail(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id, 'business_recipes', true);
  }
  @Get('quotes/:id/thumbnail') quoteThumbnail(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id, 'business_quotes', true);
  }
  @Get('quotes/:id/photo') quotePhoto(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id, 'business_quotes');
  }
  @Get('recipes/:id/photo') recipePhoto(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id, 'business_recipes');
  }
  @Get('recipes/:id/cost') recipeCost(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.recipeCost(owner, id);
  }
  @Get('recipes/:id/cost/:quantity') productionCost(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('quantity', ParseIntPipe) quantity: number,
  ) {
    return this.service.recipeCost(owner, id, quantity);
  }
  @Get('products/:id/thumbnail') productsThumbnail(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id, 'business_products', true);
  }
  @Get('products/:id/photo') photo(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(owner, id);
  }
  @Post('products/:id/link') link(
    @BusinessOwner() owner: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkDto,
  ) {
    return this.service.link(owner, id, dto.recipe);
  }
  @Post('quotes') quote(@BusinessOwner() owner: string, @Body() dto: QuoteDto) {
    return this.service.quote(owner, dto);
  }
}
