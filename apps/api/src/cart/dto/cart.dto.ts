import { IsInt, IsUUID, Max, Min } from 'class-validator';
export class AddCartItemDto { @IsUUID() productId!: string; @IsUUID() variantId!: string; @IsInt() @Min(1) @Max(20) quantity!: number; }
export class UpdateCartItemDto { @IsInt() @Min(1) @Max(20) quantity!: number; }
export class WishlistDto { @IsUUID() productId!: string; }
