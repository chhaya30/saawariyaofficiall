import { IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class AdjustInventoryDto {
  @IsUUID() variantId!: string;
  @IsInt() @Min(-100000) @Max(100000) delta!: number;
  @IsOptional() @IsString() note?: string;
}
