import { Type, Transform } from 'class-transformer';
import {
  IsString,
  Matches,
  Length,
  IsIn,
  IsInt,
  Min,
  Max,
  IsUUID,
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsObject,
  ValidateNested,
  MaxLength,
  IsBase64,
  ValidateIf,
  IsBoolean,
} from 'class-validator';
import { applyDecorators } from '@nestjs/common';

function amount(min = 0, max = 10_000_000) {
  return applyDecorators(IsInt(), Min(min), Max(max));
}
function label() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    Length(1, 90),
  );
}
export class BusinessDto {
  @label() name: string;
}
export class CreateBusinessDto extends BusinessDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['preparations'])
  activity?: 'preparations';
}
function illustration() {
  return applyDecorators(
    ValidateIf((_, v) => v !== undefined),
    Matches(/^[a-z]{1,32}$/),
  );
}
export class OfferDto extends BusinessDto {
  @illustration() icon?: string;
  @label() supplier: string;
  @IsIn(['g', 'ml', 'u']) unit: string;
  @amount(1) size: number;
  @amount(1) cents: number;
}
class CakeUseDto {
  @IsIn(['base', 'filling', 'finish', 'extra']) role: string;
  @amount(1, 10000) quantity: number;
}
export class ComponentDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(4)
  @ArrayUnique((line: CakeUseDto) => line?.role)
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => CakeUseDto)
  uses?: CakeUseDto[];
  @IsUUID() recipe: string;
  @amount(1, 10000) quantity: number;
}
class VersionDto extends BusinessDto {
  @ValidateIf((_, v) => v !== undefined) @IsUUID() previous?: string;
}
export class IngredientDto {
  @ValidateIf((_, v) => v !== undefined) @amount(0, 99) waste?: number;
  @IsUUID() offer: string;
  @amount(1) quantity: number;
}
class PhotoVersionDto extends VersionDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() removePhoto?: boolean;
  @ValidateIf((_, v) => v !== undefined)
  @IsBase64()
  @MaxLength(900000)
  photo?: string;
}
export class StageDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 400)
  instruction: string;
  @IsIn(['active', 'waiting']) kind: 'active' | 'waiting';
  @amount(0, 10080) minutes: number;
}
export class RecipeDto extends PhotoVersionDto {
  @ValidateIf((_, v) => v !== undefined) @IsUUID() requestId?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => StageDto)
  stages?: StageDto[];
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ArrayUnique((line: ComponentDto) => line?.recipe)
  @ValidateNested({ each: true })
  @Type(() => ComponentDto)
  components?: ComponentDto[];
  @amount(1, 10000) portions: number;
  @amount(0, 10080) active: number;
  @amount(0, 10080) waiting: number;
  @amount() hourly: number;
  @amount() extras: number;
  @IsString() @MaxLength(2000) steps: string;
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => IngredientDto)
  ingredients: IngredientDto[];
}
export class LinkDto {
  @IsUUID() recipe: string;
}
export class ProductDto extends PhotoVersionDto {
  @ValidateIf((_, v) => v !== undefined && v !== null) @IsUUID() stockOffer?:
    string | null;
  @illustration() icon?: string;

  @ValidateIf((_, v) => v !== undefined) @IsUUID() recipe?: string;
  @amount(1, 10000) portions: number;
  @amount() packaging: number;
  @amount(1) price: number;
}
class SimulationDto {
  @IsUUID() recipe: string;
  @amount(1) list: number;
  @amount(0, 99) discount: number;
}
class QuoteExtraDto {
  @label() name: string;
  @amount() cost: number;
  @amount() charge: number;
}

export class QuoteDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => QuoteExtraDto)
  extra?: QuoteExtraDto;
  @ValidateIf((_, v) => v !== undefined)
  @label()
  client?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID()
  customer?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(500)
  notes?: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d{2}-\d{2}-\d{2}$/)
  day?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsBase64()
  @MaxLength(900000)
  photo?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  replacement?: boolean;
  @ValidateIf((_, v) => v !== undefined)
  @amount(0, 100_000_000_000)
  expectedCost?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => SimulationDto)
  simulation?: SimulationDto;
  @IsUUID() product: string;
  @amount(1, 10000) quantity: number;
  @amount(1) price: number;
  @amount(0, 99) goal: number;
  @IsArray()
  @ArrayMaxSize(80)
  @IsUUID('all', { each: true })
  offers: string[];
  @IsBoolean() save: boolean;
}

export class PanelIdentityDto extends BusinessDto {
  @amount() revision: number;
  @IsIn(['forest', 'cocoa', 'berry', 'ocean', 'plum']) theme: string;
  @IsIn(['keep', 'remove', 'upload', 'catalog']) action: string;
  @ValidateIf((d: PanelIdentityDto) => d.action === 'upload')
  @IsBase64()
  @MaxLength(900000)
  logo?: string;
  @ValidateIf((d: PanelIdentityDto) => d.action === 'catalog')
  @amount(1)
  catalogVersion?: number;
}

export class AmendOrderDto {
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() remove?: boolean;
  @ValidateIf((_, v) => v !== undefined) @amount() cartPayments?: number;
  @IsUUID() quote: string;
  @amount() revision: number;
  @amount(0, 2147483646) version: number;
  @amount() payments: number;
  @IsIn(['confirmed', 'preparing', 'ready']) status: string;
  @Matches(/^20\d\d-\d\d-\d\dT[0-2]\d:[0-5]\d$/) delivery: string;
  @IsString() @MaxLength(500) notes: string;
  @IsUUID() customer: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => QuoteDto)
  line?: QuoteDto;
}
