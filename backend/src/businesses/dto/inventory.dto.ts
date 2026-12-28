import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  ValidateIf,
  Equals,
  Min,
  Max,
  IsUUID,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  IsObject,
  ValidateNested,
  IsBoolean,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
export class StockDto {
  @IsInt() @Min(0) @Max(2147483646) version: number;
}
export class RecountDto extends StockDto {
  @IsUUID() lot: string;
  @IsInt() @Min(0) @Max(100000000000000) amount: number;
}
export class OpeningDto extends StockDto {
  @IsUUID() offer: string;
  @IsInt() @Min(1) @Max(100000000000000) amount: number;
  @IsInt() @Min(1) @Max(10000000000) cents: number;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  expiry?: string;
}
export class PurchaseDto extends StockDto {
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  purchased?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(10000000000)
  paid?: number;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  due?: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  expiry?: string;
  @ValidateIf((_, v) => v !== undefined) @IsUUID() replace?: string;
  @ValidateIf((o: PurchaseDto) => !!o.replace)
  @Equals(true)
  equivalent?: boolean;
  @IsUUID() offer: string;
  @IsInt() @Min(1) @Max(100000) packs: number;
  @IsInt() @Min(1) @Max(10000000000) cents: number;
}
export class DiscardDto extends StockDto {
  @IsUUID() lot: string;
  @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) amount: number;
  @IsString() @MaxLength(160) @Matches(/\S/) reason: string;
}
export class BusinessOptionsDto extends StockDto {
  @IsIn(['off', 'flexible', 'strict']) inventoryMode:
    'off' | 'flexible' | 'strict';
  @IsBoolean() manualProducts: boolean;
}
export class ProductionDto extends StockDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  withoutStock?: boolean;
  @IsUUID() quote: string;
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  reuse: string[];
}
export class UseDto {
  @IsUUID() recipe: string;
  @IsUUID() offer: string;
  @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) amount: number;
}
export class StartDto extends ProductionDto {
  @IsArray()
  @ArrayMaxSize(4880)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => UseDto)
  uses: UseDto[];
}
export class YieldDto {
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  expiry?: string;
  @IsUUID() recipe: string;
  @IsInt() @Min(0) @Max(1000000000000) produced: number;
  @IsInt() @Min(0) @Max(1000000000000) keep: number;
  @IsInt() @Min(0) @Max(10000000) active: number;
  @IsInt() @Min(0) @Max(10000000000) extras: number;
}
export class FinishDto extends StockDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  expenseSequence?: number;

  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(100000000000)
  extraCost?: number;
  @IsUUID() quote: string;
  @IsInt() @Min(0) @Max(10000000000) packaging: number;
  @IsBoolean() confirm: boolean;
  @IsArray()
  @ArrayMaxSize(61)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => YieldDto)
  yields: YieldDto[];
}

export class SupplierDto {
  @IsUUID() offer: string;
  @IsInt() @Min(0) @Max(2147483647) before: number;
}
export class ContactDto {
  @IsUUID() offer: string;
  @IsInt() @Min(0) @Max(2147483646) revision: number;
  @IsString() @MaxLength(90) contact: string;
  @IsString()
  @MaxLength(32)
  @Matches(/^(?:|\+?[0-9 ()-]*[0-9][0-9 ()-]*)$/)
  phone: string;
  @IsString() @MaxLength(400) notes: string;
}

export class SupplyDto extends StockDto {
  @IsInt() @Min(1) @Max(2147483647) number: number;
  @IsUUID() offer: string;
  @IsInt() @Min(1) @Max(100000) packs: number;
  @Matches(/^20\d\d-\d\d-\d\d$/) expected: string;
}
export class SupplyActionDto extends StockDto {
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  expiry?: string;
  @IsInt() @Min(1) @Max(2147483647) number: number;
  @IsBoolean() cancel: boolean;
  @ValidateIf((d: SupplyActionDto) => !d.cancel)
  @IsInt()
  @Min(1)
  @Max(100000)
  packs: number;
  @ValidateIf((d: SupplyActionDto) => !d.cancel)
  @IsInt()
  @Min(1)
  @Max(100000000)
  cents: number;
  @ValidateIf((d: SupplyActionDto) => !d.cancel)
  @IsInt()
  @Min(0)
  @Max(100000000)
  paid: number;
  @ValidateIf((d: SupplyActionDto) => !d.cancel && d.paid < d.cents)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  due?: string;
}

export class MinimumDto {
  @IsUUID() offer: string;
  @IsInt() @Min(0) @Max(100000000000000) minimum: number;
  @IsInt() @Min(0) @Max(100000000000000) previous: number;
}

export class CounterItemDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() separate?: boolean;
  @IsUUID() product: string;
  @IsInt() @Min(1) @Max(10000) quantity: number;
  @IsInt() @Min(1) @Max(10000000) price: number;
  @IsIn(['stock', 'external']) source: 'stock' | 'external';
  @ValidateIf((d: CounterItemDto) => d.source === 'external')
  @IsInt()
  @Min(1)
  @Max(10000000)
  unitCost?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(100000000000)
  recipeTotal?: number;
}
export class CounterSaleDto extends CounterItemDto {
  @IsInt() @Min(0) @Max(2147483646) version: number;
  @IsIn(['cash', 'transfer']) method: 'cash' | 'transfer';
  @IsBoolean() confirm: boolean;
  @ValidateIf((d: CounterSaleDto) => d.confirm)
  @IsInt()
  @Min(0)
  @Max(100000000000)
  expectedCost?: number;
}

export class CounterCartDto extends StockDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique((item: CounterItemDto) =>
    typeof item?.product === 'string' ? item.product.toLowerCase() : '',
  )
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CounterItemDto)
  items: CounterItemDto[];
  @IsIn(['cash', 'transfer']) method: 'cash' | 'transfer';
  @IsBoolean() confirm: boolean;
  @ValidateIf((d: CounterCartDto) => d.confirm)
  @IsInt()
  @Min(0)
  @Max(3000000000000)
  expectedCost?: number;
}

export class StockBatchDto extends StockDto {
  @IsUUID() recipe: string;
  @IsInt() @Min(1) @Max(10000) batches: number;
  @IsInt() @Min(1) @Max(1000000000000) produced: number;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  expiry?: string;
  @IsBoolean() confirm: boolean;
  @ValidateIf((d: StockBatchDto) => d.confirm)
  @IsInt()
  @Min(0)
  @Max(100000000000)
  expectedCost?: number;
}
