import {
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
  @IsIn(['group', 'personal', 'business', 'web']) plan: string;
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
