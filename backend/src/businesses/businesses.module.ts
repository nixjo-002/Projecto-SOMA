import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { Module } from '@nestjs/common';
import { BusinessesService } from './businesses.service';
import { BusinessesController } from './businesses.controller';
@Module({
  controllers: [BusinessesController, OrdersController],
  providers: [BusinessesService, OrdersService],
})
export class BusinessesModule {}
