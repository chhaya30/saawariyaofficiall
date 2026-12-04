import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength, IsUUID, Matches, ValidateIf } from 'class-validator';

export class CreateCategoryDto {
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsString() @MinLength(2) @MaxLength(120) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) imageUrl?: string;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
}

export class UpdateCategoryDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @ValidateIf((_, value) => value !== undefined) @IsString() @MinLength(2) @MaxLength(120) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsUrl({ require_tld: true, protocols: ['https'] }) imageUrl?: string | null;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @ValidateIf((_, value) => value !== undefined) @IsBoolean() isActive?: boolean;
}

export class ReorderCategoriesDto {
  @IsArray() @ArrayMaxSize(500) @IsUUID('4', { each: true })
  ids!: string[];
}
