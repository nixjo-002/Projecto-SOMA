import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  ParseUUIDPipe,
} from '@nestjs/common';
import { IsIn, IsUUID, IsInt, Min, Max, IsOptional } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import {
  GroupAdmin,
  groupParam,
} from '../common/group-admin/group-admin.decorator';
import { LoanChangesService } from './loan-changes.service';

class Proposal {
  @IsInt() @Min(0) @Max(12) months!: number;
  @IsInt() @Min(1) total!: number;
  @IsInt() @Min(0) interest!: number;
  @IsInt() @Min(0) waived!: number;
}
class Decision {
  @IsUUID() id!: string;
  @IsIn(['approve', 'reject', 'collect']) action!:
    'approve' | 'reject' | 'collect';
  @IsOptional() @IsInt() @Min(1) received?: number;
}
@Controller('loan-changes')
export class LoanChangesController {
  constructor(private service: LoanChangesService) {}
  @Roles('user')
  @Get('member/:loanId')
  mine(
    @CurrentUser() u: AuthUser,
    @Param('loanId', ParseUUIDPipe) loan: string,
  ) {
    return this.service.member(u.sub, loan);
  }
  @Roles('user')
  @Post('member/:loanId')
  request(
    @CurrentUser() u: AuthUser,
    @Param('loanId', ParseUUIDPipe) loan: string,
    @Body() dto: Proposal,
  ) {
    return this.service.member(u.sub, loan, dto);
  }
  @Roles('admin')
  @GroupAdmin('read', groupParam('groupId'))
  @Get('manage/:groupId')
  queue(@Param('groupId', ParseUUIDPipe) group: string) {
    return this.service.queue(group);
  }
  @Roles('admin')
  @GroupAdmin('write', groupParam('groupId'))
  @Post('manage/:groupId')
  decide(
    @CurrentUser() u: AuthUser,
    @Param('groupId', ParseUUIDPipe) group: string,
    @Body() dto: Decision,
  ) {
    return this.service.decide(u.sub, group, dto);
  }
}
