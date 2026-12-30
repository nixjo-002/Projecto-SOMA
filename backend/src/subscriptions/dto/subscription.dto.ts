import {
  ValidateIf,
  IsBase64,
  IsBoolean,
  IsOptional,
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
class ChangeDto extends PlanDto {
  @IsOptional() @IsIn(['upgrade', 'cancel', 'restore']) webAction?:
    'upgrade' | 'cancel' | 'restore';
  @IsOptional() @IsInt() @Min(0) @Max(10000000) webAmount?: number;
}
export class SubscriptionDto extends ChangeDto {
  @IsOptional() @IsBoolean() autoRenew?: boolean;
  @IsOptional() @IsBoolean() configureOnly?: boolean;
  @IsOptional() @IsIn([7, 14, 30]) trial?: number;
  @IsUUID() target: string;
  @IsIn(['payment', 'pause', 'resume', 'courtesy']) action:
    'payment' | 'pause' | 'resume' | 'courtesy';
  @IsOptional() @IsInt() @Min(0) @Max(10000000) discount?: number;
  @IsOptional() @IsString() @MaxLength(200) reason?: string;
  @Matches(/^\d{1,19}$/) previous: string;
  @IsInt() @Min(0) @Max(10000000) units: number;
  @IsString() @MaxLength(100) reference: string;
  @Matches(/^20\d\d-\d\d-\d\d$/) today: string;
}
export class PriceDto extends PlanDto {
  @IsOptional() @Matches(/^20\d\d-\d\d-\d\d$/) today?: string;
  @IsOptional() @IsInt() @Min(0) @Max(9999999) promo?: number;
  @IsOptional() @IsInt() @Min(0) @Max(365) promoDays?: number;
  @IsInt() @Min(0) @Max(30) grace: number;
  @IsOptional() @IsInt() @Min(1) @Max(30) reminder?: number;
}
export class InstructionsDto {
  @IsInt() @Min(0) revision: number;
  @IsString() @MaxLength(800) instructions: string;
}
export class RenewalDto extends ChangeDto {
  @IsOptional() @Matches(/^20\d\d-\d\d-\d\d$/) today?: string;
  @IsOptional() @IsInt() @Min(1) instructionRevision?: number;
  @Matches(/^\d{1,19}$/) previous: string;
  @IsString() @MaxLength(100) reference: string;
  @ValidateIf(
    (d: RenewalDto) => d.webAction !== 'cancel' && d.webAction !== 'restore',
  )
  @IsBase64()
  @MaxLength(900000)
  proof: string;
}
export class ReviewDto {
  @IsUUID() id: string;
  @IsIn(['approve', 'reject']) decision: 'approve' | 'reject';
  @IsString() @MaxLength(300) reason: string;
}
