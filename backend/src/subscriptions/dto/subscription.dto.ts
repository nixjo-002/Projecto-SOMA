import {
  IsBase64,
  IsIn,
  IsInt,
  IsUUID,
  Matches,
  Min,
  Max,
  MaxLength,
  IsString,
} from 'class-validator';
export class PlanDto {
  @IsIn(['personal', 'business', 'web']) plan: string;
  @IsInt() @Min(1) revision: number;
  @IsInt() @Min(1) @Max(10000000) cents: number;
  @IsInt() @Min(1) @Max(36) months: number;
}
export class SubscriptionDto extends PlanDto {
  @IsUUID() target: string;
  @IsIn(['payment', 'pause', 'resume']) action: 'payment' | 'pause' | 'resume';
  @Matches(/^\d{1,19}$/) previous: string;
  @IsInt() @Min(0) @Max(10000000) units: number;
  @IsString() @MaxLength(100) reference: string;
  @Matches(/^20\d\d-\d\d-\d\d$/) today: string;
}
export class PriceDto extends PlanDto {
  @IsInt() @Min(0) @Max(30) grace: number;
}
export class RenewalDto extends PlanDto {
  @Matches(/^\d{1,19}$/) previous: string;
  @IsString() @MaxLength(100) reference: string;
  @IsBase64() @MaxLength(900000) proof: string;
}
export class ReviewDto {
  @IsUUID() id: string;
  @IsIn(['approve', 'reject']) decision: 'approve' | 'reject';
  @IsString() @MaxLength(300) reason: string;
}
