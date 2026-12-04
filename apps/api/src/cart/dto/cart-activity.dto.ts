import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const GUEST_ACTIVITY_TYPES = [
  'ADD_TO_CART',
  'REMOVE_FROM_CART',
  'CART_QUANTITY_UPDATED',
] as const;

export class GuestCartActivityEventDto {
  @IsUUID()
  eventKey!: string;

  @IsUUID()
  anonymousCartId!: string;

  @IsIn(GUEST_ACTIVITY_TYPES)
  eventType!: (typeof GUEST_ACTIVITY_TYPES)[number];

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  quantity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  previousQuantity?: number;

  @IsInt()
  @Min(0)
  @Max(10000)
  itemCount!: number;

  @IsDateString()
  occurredAt!: string;
}

export class GuestCartActivityBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => GuestCartActivityEventDto)
  events!: GuestCartActivityEventDto[];
}

export class GuestCartItemDto {
  @IsUUID()
  productId!: string;

  @IsUUID()
  variantId!: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  quantity!: number;
}

export class MergeGuestCartDto {
  @IsUUID()
  anonymousCartId!: string;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => GuestCartItemDto)
  items!: GuestCartItemDto[];
}
