import { IsIn, IsObject, IsOptional, IsString, IsUUID, ValidateNested, IsArray, ArrayMinSize, ArrayMaxSize, IsInt, Min, Max, MaxLength, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export const MAX_CHECKOUT_LINES = 20;

class CheckoutItemDto {
  @IsUUID() variantId!: string;
  @IsInt() @Min(1) @Max(20) quantity!: number;
}

class ShippingAddressDto {
  @IsString() @MinLength(2) @MaxLength(80) fullName!: string;
  @IsString() @MinLength(7) @MaxLength(24) phone!: string;
  @IsString() @MinLength(3) @MaxLength(180) line1!: string;
  @IsOptional() @IsString() @MaxLength(180) line2?: string;
  @IsString() @MinLength(2) @MaxLength(80) city!: string;
  @IsString() @MinLength(2) @MaxLength(80) state!: string;
  @IsString() @MinLength(4) @MaxLength(16) postalCode!: string;
  @IsOptional() @IsString() @MaxLength(80) country?: string;
}

export class CreateCheckoutDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_CHECKOUT_LINES) @ValidateNested({ each: true }) @Type(() => CheckoutItemDto)
  items!: CheckoutItemDto[];

  @IsObject() @ValidateNested() @Type(() => ShippingAddressDto)
  shippingAddress!: ShippingAddressDto;

  @IsIn(['RAZORPAY', 'COD']) paymentMethod!: 'RAZORPAY' | 'COD';
  @IsUUID('4', { message: 'idempotencyKey is required and must be a UUID v4' })
  idempotencyKey!: string;
}
