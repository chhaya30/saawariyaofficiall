import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

export class CreateVariantDto {
  @IsString() @MinLength(2) @MaxLength(80) sku!: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string;
  @IsOptional() @IsString() @MaxLength(60) color?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(99999999) price?: number;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(10000000) onHand?: number;
}

export class UpdateVariantDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(2) @MaxLength(80) sku?: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string | null;
  @IsOptional() @IsString() @MaxLength(60) color?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(99999999) price?: number | null;
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isActive?: boolean;
}
