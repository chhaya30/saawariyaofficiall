import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class StoreSaleDto {
  @IsUUID() variantId!: string;
  @IsInt() @Min(1) @Max(100) quantity!: number;
  @IsOptional() @IsString() note?: string;
}
