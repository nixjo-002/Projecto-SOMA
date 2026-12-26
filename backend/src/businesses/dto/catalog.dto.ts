import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { BusinessDto } from './business.dto';

export class CatalogDto {
  @IsBoolean() enabled: boolean;
  @IsInt() @Min(0) @Max(2147483646) version: number;
  @IsIn(['miel', 'bosque']) theme: 'miel' | 'bosque';
  @IsString() @MaxLength(180) intro: string;
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayUnique()
  @ArrayMaxSize(30)
  products: string[];
}
export class InquiryDto extends BusinessDto {
  @IsUUID('4') id: string;
  @IsUUID('4') product: string;
  @IsInt() @Min(1) @Max(2147483647) version: number;
  @IsInt() @Min(1) @Max(10000) quantity: number;
  @Matches(/^[+]?[0-9]{7,15}$/) phone: string;
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/) delivery: string;
  @IsString() @MaxLength(500) notes: string;
}
export class ReviewDto {
  @IsUUID('4') id: string;
  @IsIn(['archive', 'quote']) action: 'archive' | 'quote';
}
