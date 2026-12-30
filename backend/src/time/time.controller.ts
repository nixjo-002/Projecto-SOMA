import { Controller, Get, Post, Body } from '@nestjs/common';
import { TimeService } from './time.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('time')
export class TimeController {
    constructor(private readonly timeService: TimeService) { }

    @Public()
    @Get()
    getConfig() {
        return this.timeService.getConfig();
    }

    @Roles('admin')
    @Post()
    async setTime(
        @Body('targetDate') targetDate: string | null,
        @Body('expectedOffset') expectedOffset?: number,
        @Body('expectedSimulated') expectedSimulated?: boolean,
    ) {
        await this.timeService.setTime(targetDate, expectedOffset, expectedSimulated);
        return this.timeService.getConfig();
    }
}
