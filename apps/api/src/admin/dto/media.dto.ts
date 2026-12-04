import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, IsUrl, IsUUID, Max, MaxLength, Min, ValidateIf } from 'class-validator';

export class CreateProductMediaDto {
  @IsUrl({ require_tld: true, protocols: ['https'] }) url!: string;
  @IsOptional() @IsString() @MaxLength(300) alt?: string;
  @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
}

export class UpdateProductMediaDto {
  @ValidateIf((_, value) => value !== undefined) @IsUrl({ require_tld: true, protocols: ['https'] }) url?: string;
  @IsOptional() @IsString() @MaxLength(300) alt?: string | null;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) @Max(10000) sortOrder?: number;
}

export class ReorderProductMediaDto {
  @IsArray() @ArrayMaxSize(20) @IsUUID('4', { each: true })
  ids!: string[];
}
