import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUUID, IsUrl, IsIn, Matches,
  Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested, ArrayMaxSize,
} from 'class-validator';

class VariantInput {
  @IsString() @MinLength(2) @MaxLength(80) sku!: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string;
  @IsOptional() @IsString() @MaxLength(60) color?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(99999999) price?: number;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(10000000) onHand?: number;
}

export class CreateProductDto {
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsString() @MinLength(2) @MaxLength(180) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsString() @MinLength(1) @MaxLength(10000) description!: string;
  @IsNumber() @Min(0) @Max(99999999) basePrice!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(99999999) compareAtPrice?: number | null;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsString() @MaxLength(300) shortDescription?: string;
  @ValidateIf((_, value) => value !== undefined) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(80, { each: true }) tags?: string[];
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isFeatured?: boolean;
  @ValidateIf((_, value) => value !== undefined) @IsUrl({ require_tld: true, protocols: ['https'] }) imageUrl?: string;
  @ValidateIf((_, value) => value !== undefined) @IsIn(['DRAFT', 'ACTIVE', 'ARCHIVED']) status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  @ValidateIf((_, value) => value !== undefined) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => VariantInput) variants?: VariantInput[];
}

export class UpdateProductDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(2) @MaxLength(180) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug?: string;
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(1) @MaxLength(10000) description?: string;
  @ValidateIf((_, value) => value !== undefined) @IsNumber() @Min(0) @Max(99999999) basePrice?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(99999999) compareAtPrice?: number | null;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsString() @MaxLength(300) shortDescription?: string;
  @ValidateIf((_, value) => value !== undefined) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(80, { each: true }) tags?: string[];
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isFeatured?: boolean;
  @ValidateIf((_, value) => value !== undefined) @IsUrl({ require_tld: true, protocols: ['https'] }) imageUrl?: string;
  @ValidateIf((_, value) => value !== undefined) @IsIn(['DRAFT', 'ACTIVE', 'ARCHIVED']) status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
}
