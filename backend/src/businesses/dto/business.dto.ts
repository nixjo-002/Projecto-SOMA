import { Type, Transform } from 'class-transformer';
import {
  IsString,
  Length,
  IsIn,
  IsInt,
  Min,
  Max,
  IsUUID,
  IsArray,
  ArrayMaxSize,
  ArrayMinSize,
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
export class OfferDto extends BusinessDto {
  @label() supplier: string;
  @IsIn(['g', 'ml', 'u']) unit: string;
  @amount(1) size: number;
  @amount(1) cents: number;
}
export class IngredientDto {
  @IsUUID() offer: string;
  @amount(1) quantity: number;
}
export class RecipeDto extends BusinessDto {
  @amount(1, 10000) portions: number;
  @amount(0, 10080) active: number;
  @amount(0, 10080) waiting: number;
  @amount() hourly: number;
  @amount() extras: number;
  @IsString() @MaxLength(2000) steps: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => IngredientDto)
  ingredients: IngredientDto[];
}
export class LinkDto {
  @IsUUID() recipe: string;
}
export class ProductDto extends BusinessDto {
  @ValidateIf((_, v) => v !== undefined) @IsUUID() recipe?: string;
  @amount(1, 10000) portions: number;
  @amount() packaging: number;
  @amount(1) price: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsBase64()
  @MaxLength(900000)
  photo?: string;
}
export class QuoteDto {
  @IsUUID() product: string;
  @amount(1, 10000) quantity: number;
  @amount(1) price: number;
  @amount(0, 99) goal: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(80)
  @IsUUID('all', { each: true })
  offers: string[];
  @IsBoolean() save: boolean;
}
