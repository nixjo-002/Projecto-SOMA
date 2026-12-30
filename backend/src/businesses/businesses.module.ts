import { ManagedBusinessesController } from './managed-businesses.controller';
import { TeamController } from './team.controller';
import { TeamService } from './team.service';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { CatalogController, StorefrontController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { InventoryService } from './inventory.service';
import { InventoryController } from './inventory.controller';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { Module } from '@nestjs/common';
import { BusinessesService } from './businesses.service';
import { BusinessesController } from './businesses.controller';
@Module({
  controllers: [
    ManagedBusinessesController,
    TeamController,
    SalesController,
    BusinessesController,
    OrdersController,
    InventoryController,
    CatalogController,
    StorefrontController,
  ],
  providers: [
    TeamService,
    SalesService,
    BusinessesService,
    OrdersService,
    InventoryService,
    CatalogService,
  ],
})
export class BusinessesModule {}
