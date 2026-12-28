import {
  IsBoolean,
  IsObject,
  ValidateNested,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  ValidateIf,
  Matches,
  Min,
  Max,
  MaxLength,
  NotEquals,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BusinessDto, QuoteDto } from './business.dto';

export class CustomerDto extends BusinessDto {
  @IsString() @Matches(/^(?:[+]?[0-9]{7,15})?$/) phone: string;
}
export class ScheduleDto {
  @IsUUID() quote: string;
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/) delivery: string;
  @IsInt() @Min(0) @Max(1440) buffer: number;
}
export class OrderDto extends ScheduleDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => QuoteDto)
  newQuote?: QuoteDto;
  @ValidateIf((_, v) => v !== undefined) @IsUUID() inquiry?: string;
  @ValidateIf((_, v) => v !== 'new')
  @IsUUID()
  customer: string;
  @ValidateIf((o: OrderDto, v) => o.customer === 'new' || v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CustomerDto)
  newCustomer?: CustomerDto;
  @IsString() @MaxLength(500) notes: string;
}
export class MoveOrderDto extends ScheduleDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() pickupOnly?: boolean;
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/) previous: string;
  @IsInt() @Min(0) @Max(1440) previousBuffer: number;
}
export class StatusDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  usedPercent?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['confirmed', 'preparing', 'ready'])
  previousStatus?: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/)
  previousDelivery?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  payments?: number;
  @IsUUID() quote: string;
  @IsIn(['preparing', 'ready', 'delivered', 'cancelled']) status:
    'preparing' | 'ready' | 'delivered' | 'cancelled';
}
export class CollectionDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() correction?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() commercial?: boolean;
  @IsUUID() quote: string;
  @IsInt() @Min(1) @Max(2147483647) sequence: number;
  @IsInt() @Min(-100000000000) @Max(100000000000) @NotEquals(0) cents: number;
  @IsIn(['cash', 'transfer']) method: 'cash' | 'transfer';
}

export class PaymentDueDto {
  @IsUUID() id: string;
  @IsBoolean() grouped: boolean;
  @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) balance: number;
  @Matches(/^(?:20\d\d-\d\d-\d\d)?$/) previous: string;
  @Matches(/^(?:20\d\d-\d\d-\d\d)?$/) day: string;
}
