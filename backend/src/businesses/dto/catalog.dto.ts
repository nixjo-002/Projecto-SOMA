import {
  ArrayMaxSize,
  ArrayMinSize,
  ValidateIf,
  IsBase64,
  IsObject,
  ValidateNested,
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
import { Type } from 'class-transformer';
import { BusinessDto } from './business.dto';

class LabelDto {
  @IsUUID('4') product: string;
  @IsString() @MaxLength(32) label: string;
}
const kinds = ['photo', 'cover', 'logo', 'promo'] as const;
export class CatalogMediaDto {
  @IsIn(['list', 'rename', 'favorite', 'delete', 'import-logo']) action:
    'list' | 'rename' | 'favorite' | 'delete' | 'import-logo';
  @ValidateIf((d: CatalogMediaDto) =>
    ['rename', 'favorite', 'delete'].includes(d.action),
  )
  @IsUUID('4')
  id?: string;
  @ValidateIf((d: CatalogMediaDto) => d.action === 'rename')
  @IsString()
  @Matches(/\S/)
  @MaxLength(64)
  title?: string;
  @ValidateIf((d: CatalogMediaDto) => d.action === 'favorite')
  @IsBoolean()
  favorite?: boolean;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(128)
  offset?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(64)
  search?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn([...kinds, 'all', 'favorites', 'unused'])
  filter?: string;
}
export class CatalogImageDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(64)
  title?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(kinds)
  kind?: (typeof kinds)[number];
  @IsBase64() @MaxLength(900000) image: string;
}
export class ListingDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(60)
  variantGroup?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(4)
  @IsUUID('4', { each: true })
  @ArrayUnique()
  gallery?: string[];
  @IsUUID('4') product: string;
  @IsString() @MaxLength(280) description: string;
  @IsBoolean() hiddenPhoto: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') image?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(10000000)
  price?: number;
}
class StoreSectionDto {
  @IsIn(['banner', 'carousel', 'gallery', 'featured']) kind:
    'banner' | 'carousel' | 'gallery' | 'featured';
  @IsString() @MaxLength(64) title: string;
  @IsString() @MaxLength(180) text: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(6)
  @IsUUID('4', { each: true })
  @ArrayUnique()
  refs: string[];
}
export class CampaignDto {
  @IsIn(['auto', 'coupon', 'combo']) kind: 'auto' | 'coupon' | 'combo';
  @IsInt() @Min(1) @Max(90) percent: number;
  @IsInt() @Min(0) @Max(99) margin: number;
  @Matches(/^20\d{2}-\d{2}-\d{2}$/) start: string;
  @Matches(/^20\d{2}-\d{2}-\d{2}$/) end: string;
  @Matches(/^(?:[A-Z0-9-]{4,20})?$/) code: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  products: string[];
}
export class CampaignCheckDto {
  @IsObject() @ValidateNested() @Type(() => CampaignDto) campaign: CampaignDto;
  @IsArray()
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ListingDto)
  listings: ListingDto[];
}
export class CouponDto {
  @IsInt() @Min(1) version: number;
  @Matches(/^[A-Z0-9-]{4,20}$/) coupon: string;
}
export class ProfileDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CampaignDto)
  campaign?: CampaignDto;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(6)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => StoreSectionDto)
  sections?: StoreSectionDto[];
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') logoId?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['symbol', 'wide'])
  logoStyle?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['plain', 'light', 'dark'])
  logoBackground?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['auto', 'serif', 'sans'])
  titleFont?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(120)
  announcement?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['top', 'bottom'])
  infoPosition?: string;
  @IsString() @MaxLength(90) name: string;
  @IsString() @MaxLength(64) tagline: string;
  @IsString() @MaxLength(500) story: string;
  @IsString() @MaxLength(120) location: string;
  @IsString() @MaxLength(140) hours: string;
  @Matches(/^(?:[1-9]\d{6,14})?$/) whatsapp: string;
  @Matches(/^[a-zA-Z0-9_.]{0,30}$/) instagram: string;
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') cover?: string;
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') mobileCover?: string;
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') cardImage?: string;
  @IsIn(['auto', 'grid', 'list']) mobile: string;
  @IsIn(['auto', 'grid', 'list']) desktop: string;
}
const themes = [
  'miel',
  'bosque',
  'ebano',
  'lino',
  'brasa',
  'estudio',
  'costa',
  'tinta',
] as const;
export const catalogAddress =
  /^(?!vista$|borrador$)(?=.{3,32}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
export class CatalogDto {
  @ValidateIf((_, v) => v !== undefined)
  @Matches(catalogAddress, { message: 'Revisa la dirección de la tienda.' })
  slug?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ProfileDto)
  profile?: ProfileDto;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((x: ListingDto) =>
    typeof x?.product === 'string' ? x.product.toLowerCase() : null,
  )
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ListingDto)
  listings?: ListingDto[];
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^(?:#[0-9a-fA-F]{6})?$/)
  accent?: string;
  @ValidateIf((_, v) => v !== undefined && v !== '')
  @IsBase64()
  @MaxLength(900000)
  logo?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((x: LabelDto) => x?.product)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => LabelDto)
  categories?: LabelDto[];
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(365)
  @ArrayUnique()
  @Matches(/^20\d{2}-\d{2}-\d{2}$/, { each: true })
  closed?: string[];
  @IsBoolean() enabled: boolean;
  @IsInt() @Min(0) @Max(2147483646) version: number;
  @IsIn(themes) theme: (typeof themes)[number];
  @IsString() @MaxLength(180) intro: string;
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayUnique()
  @ArrayMaxSize(30)
  products: string[];
}
export class VisitDto {
  @IsUUID('4') visit: string;
  @IsInt() @Min(1) @Max(2147483647) version: number;
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((id: string) =>
    typeof id === 'string' ? id.toLowerCase() : null,
  )
  @IsUUID('4', { each: true })
  seen: string[];
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique((id: string) =>
    typeof id === 'string' ? id.toLowerCase() : null,
  )
  @IsUUID('4', { each: true })
  added: string[];
}
export class StatsDto {
  @IsIn([7, 30, 90]) days: number;
}
class ContactDto extends BusinessDto {
  @ValidateIf((_, v) => v !== undefined) @IsUUID('4') visit?: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^[A-Z0-9-]{4,20}$/)
  coupon?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1)
  @Max(3000000000000)
  expectedTotal?: number;
  @IsUUID('4') id: string;
  @IsInt() @Min(1) @Max(2147483647) version: number;
  @Matches(/^[+]?[0-9]{7,15}$/) phone: string;
  @Matches(/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/) delivery: string;
  @IsString() @MaxLength(500) notes: string;
}
export class ReviewDto {
  @IsUUID('4') id: string;
  @IsIn(['archive', 'quote']) action: 'archive' | 'quote';
}

class CartLine {
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MaxLength(160)
  instruction?: string;
  @IsUUID('4') product: string;
  @IsInt() @Min(1) @Max(10000) quantity: number;
}
export class InquiryDto extends ContactDto {
  @IsUUID('4') product: string;
  @IsInt() @Min(1) @Max(10000) quantity: number;
}
export class CartDto extends ContactDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ArrayUnique((x: CartLine) =>
    typeof x?.product === 'string' ? x.product.toLowerCase() : null,
  )
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CartLine)
  items: CartLine[];
}
