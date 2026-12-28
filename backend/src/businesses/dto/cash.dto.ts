import {
  IsIn,
  IsUUID,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
  Matches,
} from 'class-validator';
export class LinkExpenseDto {
  @IsUUID() quote: string;
  @IsInt() @Min(1) sequence: number;
  @IsInt() @Min(1) cents: number;
}
export class CashDto {
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID()
  extraQuote?: string;
  @IsInt() @Min(1) @Max(2147483647) sequence: number;
  @IsIn(['expense', 'bill', 'payment', 'deposit', 'withdrawal', 'close']) kind:
    'expense' | 'bill' | 'payment' | 'deposit' | 'withdrawal' | 'close';
  @IsInt() @Min(0) @Max(100000000) cents: number;
  @IsString() @Length(1, 100) label: string;
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^20\d\d-\d\d-\d\d$/)
  due?: string;
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1) bill?: number;
}
