import { Controller, Get } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { DatabaseService } from '../database.service';
import { eligibleOwners } from './business-owner';

@Controller('businesses/admin')
@Roles('admin')
export class ManagedBusinessesController {
  constructor(private db: DatabaseService) {}

  @Get()
  async list() {
    const { rows } = await this.db.getPool().query<Record<string, string | null>>(eligibleOwners);
    return rows;
  }
}
