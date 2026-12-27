import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { StockDto } from './inventory.dto';
const optional = () => ValidateIf((_, v) => v !== undefined);
export class InvoiceLineDto {
  @IsString() @MaxLength(25) code: string;
  @Matches(/\S/) @MaxLength(300) description: string;
  @Matches(/\S/) @MaxLength(90) name: string;
  @IsIn(['g', 'u', 'ml']) unit: string;
  @IsInt() @Min(1) @Max(10000000) size: number;
  @IsInt() @Min(1) @Max(100000) packs: number;
  @IsInt() @Min(1) @Max(100000000) cents: number;
  @optional() @IsUUID() offer?: string;
  @optional() @Matches(/^20\d\d-\d\d-\d\d$/) expiry?: string;
  @IsBoolean() remember: boolean;
}
export class InvoiceDto extends StockDto {
  @Matches(/^\d{13}$/) ruc: string;
  @Matches(/^\d{3}-\d{3}-\d{9}$/) number: string;
  @optional() @Matches(/^\d{49}$/) accessKey?: string;
  @Matches(/\S/) @MaxLength(90) supplier: string;
  @Matches(/^20\d\d-\d\d-\d\d$/) issued: string;
  @Matches(/^20\d\d-\d\d-\d\d$/) purchased: string;
  @IsInt() @Min(1) @Max(100000000) cents: number;
  @IsInt() @Min(0) @Max(100000000) paid: number;
  @optional() @Matches(/^20\d\d-\d\d-\d\d$/) due?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(80)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines: InvoiceLineDto[];
}
