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
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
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

@Controller('businesses/me')
@Roles('user')
export class BusinessesController {
  constructor(private service: BusinessesService) {}
  @Post('identity') identity(
    @CurrentUser() u: AuthUser,
    @Body() d: PanelIdentityDto,
  ) {
    return this.service.identity(u.sub, d);
  }
  @Post('amend') amend(@CurrentUser() u: AuthUser, @Body() d: AmendOrderDto) {
    return this.service.amend(u.sub, d);
  }
  @Post('options') options(
    @CurrentUser() u: AuthUser,
    @Body() d: BusinessOptionsDto,
  ) {
    return this.service.options(u.sub, d);
  }
  @Get() dashboard(@CurrentUser() u: AuthUser) {
    return this.service.dashboard(u.sub);
  }
  @Get('insights/:month') insights(
    @CurrentUser() u: AuthUser,
    @Param('month') month: string,
  ) {
    return this.service.insights(u.sub, month);
  }
  @Get('quotes/:before')
  earlierQuotes(
    @CurrentUser() u: AuthUser,
    @Param('before', ParseUUIDPipe) before: string,
  ) {
    return this.service.earlierQuotes(u.sub, before);
  }
  @Get('summary') async summary(@CurrentUser() u: AuthUser) {
    return { shop: await this.service.summary(u.sub) };
  }
  @Post() create(@CurrentUser() u: AuthUser, @Body() dto: CreateBusinessDto) {
    return this.service.create(u.sub, dto.name, dto.activity);
  }
  @Post('cost-defaults') defaults(
    @CurrentUser() u: AuthUser,
    @Body() dto: CostDefaultsDto,
  ) {
    return this.service.saveDefaults(u.sub, dto);
  }
  @Post('link-expense')
  linkExpense(@CurrentUser() u: AuthUser, @Body() dto: LinkExpenseDto) {
    return this.service.linkExpense(u.sub, dto);
  }
  @Post('cash') cash(@CurrentUser() u: AuthUser, @Body() dto: CashDto) {
    return this.service.cash(u.sub, dto);
  }
  @Post('offers') offer(@CurrentUser() u: AuthUser, @Body() dto: OfferDto) {
    return this.service.offer(u.sub, dto);
  }
  @Post('recipes/preview') previewRecipe(
    @CurrentUser() u: AuthUser,
    @Body() dto: RecipeDto,
  ) {
    return this.service.previewRecipe(u.sub, dto);
  }
  @Post('recipes') recipe(@CurrentUser() u: AuthUser, @Body() dto: RecipeDto) {
    return this.service.recipe(u.sub, dto);
  }
  @Post('products') product(
    @CurrentUser() u: AuthUser,
    @Body() dto: ProductDto,
  ) {
    return this.service.product(u.sub, dto);
  }
  @Get('recipes/:id/thumbnail') recipesThumbnail(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id, 'business_recipes', true);
  }
  @Get('quotes/:id/thumbnail') quoteThumbnail(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id, 'business_quotes', true);
  }
  @Get('quotes/:id/photo') quotePhoto(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id, 'business_quotes');
  }
  @Get('recipes/:id/photo') recipePhoto(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id, 'business_recipes');
  }
  @Get('recipes/:id/cost') recipeCost(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.recipeCost(u.sub, id);
  }
  @Get('recipes/:id/cost/:quantity') productionCost(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('quantity', ParseIntPipe) quantity: number,
  ) {
    return this.service.recipeCost(u.sub, id, quantity);
  }
  @Get('products/:id/thumbnail') productsThumbnail(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id, 'business_products', true);
  }
  @Get('products/:id/photo') photo(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.photo(u.sub, id);
  }
  @Post('products/:id/link') link(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkDto,
  ) {
    return this.service.link(u.sub, id, dto.recipe);
  }
  @Post('quotes') quote(@CurrentUser() u: AuthUser, @Body() dto: QuoteDto) {
    return this.service.quote(u.sub, dto);
  }
}
