import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsUUID,
  IsInt,
  Min,
  Max,
  IsString,
  MaxLength,
  IsBase64,
  ValidateIf,
  Matches,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  ValidateNested,
  IsObject,
  NotEquals,
} from 'class-validator';

export class SaleDto {
  @IsUUID('4') cart: string;
}
export class ReceiptDto extends SaleDto {
  @IsInt() @Min(1) @Max(2147483647) sequence: number;
}
export class PaymentDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() correction?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() commercial?: boolean;
  @IsInt() @NotEquals(0) @Min(-3000000000000) @Max(3000000000000) cents: number;
  @IsIn(['cash', 'transfer']) method: 'cash' | 'transfer';
  @IsString() @MaxLength(100) reference: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsBase64()
  @MaxLength(900000)
  proof?: string;
}
export class SalePaymentDto extends ReceiptDto {
  @IsObject() @ValidateNested() @Type(() => PaymentDto) payment: PaymentDto;
}
export class BookDto extends SaleDto {
  @IsArray()
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsUUID('4', { each: true })
  quotes: string[];
  @ValidateIf((_, v) => v !== 'new') @IsUUID('4') customer: string;
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/) delivery: string;
  @IsInt() @Min(0) @Max(1440) buffer: number;
  @IsInt() @Min(0) @Max(3000000000000) discount: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => PaymentDto)
  advance?: PaymentDto;
}
export class SaleStatusDto extends SaleDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  usedPercent?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @IsIn(['confirmed', 'preparing', 'ready'], { each: true })
  previousStatuses?: string[];
  @IsIn(['delivered', 'cancelled']) status: 'delivered' | 'cancelled';
  @IsInt() @Min(0) @Max(2147483647) payments: number;
}
