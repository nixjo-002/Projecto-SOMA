import { MobilePush, PushController } from './mobile-push';
import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  controllers: [EventsController, PushController],
  providers: [EventsService, MobilePush],
})
export class EventsModule {}
