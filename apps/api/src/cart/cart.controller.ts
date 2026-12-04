import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { JwtAuthGuard, AuthenticatedRequest } from '../common/guards/jwt-auth.guard';
import { CartService } from './cart.service';
import { AddCartItemDto, UpdateCartItemDto, WishlistDto } from './dto/cart.dto';
import { AddressDto, UpdateAddressDto } from './dto/address.dto';
import { MergeGuestCartDto } from './dto/cart-activity.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private readonly cart: CartService) {}
  @Get('account/me') me(@Req() req: AuthenticatedRequest) { return this.cart.profile(req.user.sub); }
  @Patch('account/me') updateProfile(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) { return this.cart.updateProfile(req.user.sub, dto); }
  @Get('account/addresses') addresses(@Req() req: AuthenticatedRequest) { return this.cart.addresses(req.user.sub); }
  @Post('account/addresses') addAddress(@Req() req: AuthenticatedRequest, @Body() dto: AddressDto) { return this.cart.addAddress(req.user.sub, dto); }
  @Patch('account/addresses/:id') updateAddress(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateAddressDto) { return this.cart.updateAddress(req.user.sub, id, dto); }
  @Delete('account/addresses/:id') deleteAddress(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.cart.deleteAddress(req.user.sub, id); }
  @Get('cart') getCart(@Req() req: AuthenticatedRequest) { return this.cart.get(req.user.sub); }
  @Post('cart/merge-guest') mergeGuestCart(@Req() req: AuthenticatedRequest, @Body() dto: MergeGuestCartDto) { return this.cart.mergeGuestCart(req.user.sub, dto); }
  @Post('cart/items') add(@Req() req: AuthenticatedRequest, @Body() dto: AddCartItemDto) { return this.cart.add(req.user.sub, dto.productId, dto.variantId, dto.quantity); }
  @Patch('cart/items/:id') update(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateCartItemDto) { return this.cart.update(req.user.sub, id, dto.quantity); }
  @Delete('cart/items/:id') remove(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.cart.remove(req.user.sub, id); }
  @Delete('cart') clear(@Req() req: AuthenticatedRequest) { return this.cart.clear(req.user.sub); }
  @Get('wishlist') wishlist(@Req() req: AuthenticatedRequest) { return this.cart.wishlist(req.user.sub); }
  @Post('wishlist') addWishlist(@Req() req: AuthenticatedRequest, @Body() dto: WishlistDto) { return this.cart.addWishlist(req.user.sub, dto.productId); }
  @Delete('wishlist/:productId') removeWishlist(@Req() req: AuthenticatedRequest, @Param('productId', new ParseUUIDPipe()) productId: string) { return this.cart.removeWishlist(req.user.sub, productId); }
}
