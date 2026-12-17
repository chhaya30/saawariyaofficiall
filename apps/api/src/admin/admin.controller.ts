import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Patch,
  Post, Query, Req, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard, AuthenticatedRequest } from '../common/guards/jwt-auth.guard';
import { CheckoutService } from '../checkout/checkout.service';
import { AdminService } from './admin.service';
import { UploadedImageFile } from './r2-storage.service';
import { CreateCategoryDto, ReorderCategoriesDto, UpdateCategoryDto } from './dto/category.dto';
import { CreateProductMediaDto, ReorderProductMediaDto, UpdateProductMediaDto } from './dto/media.dto';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { CreateVariantDto, UpdateVariantDto } from './dto/variant.dto';
import { CartAnalyticsService } from '../cart/cart-analytics.service';

function assertStaff(req: AuthenticatedRequest) {
  if (!['ADMIN', 'STAFF'].includes(req.user.role)) throw new ForbiddenException('Staff access required');
}

function assertAdmin(req: AuthenticatedRequest) {
  if (req.user.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
}

@Controller('admin/products')
@UseGuards(JwtAuthGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list(
    @Req() req: AuthenticatedRequest, @Query('page') page?: string, @Query('pageSize') pageSize?: string,
    @Query('search') search?: string, @Query('status') status?: string, @Query('categoryId') categoryId?: string,
  ) {
    assertStaff(req);
    return this.admin.listProducts({ page, pageSize, search, status, categoryId });
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateProductDto) {
    assertStaff(req);
    return this.admin.createProduct(dto, req.user.sub);
  }

  @Patch(':id')
  update(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateProductDto) {
    assertStaff(req);
    return this.admin.updateProduct(id, dto);
  }

  @Delete(':id')
  archive(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    assertStaff(req);
    return this.admin.archiveProduct(id);
  }

  @Post(':id/variants')
  createVariant(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: CreateVariantDto,
  ) {
    assertStaff(req);
    return this.admin.createVariant(id, dto, req.user.sub);
  }

  @Patch(':id/variants/:variantId')
  updateVariant(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Param('variantId', new ParseUUIDPipe()) variantId: string, @Body() dto: UpdateVariantDto,
  ) {
    assertStaff(req);
    return this.admin.updateVariant(id, variantId, dto);
  }

  @Delete(':id/variants/:variantId')
  archiveVariant(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Param('variantId', new ParseUUIDPipe()) variantId: string,
  ) {
    assertStaff(req);
    return this.admin.archiveVariant(id, variantId);
  }

  @Post(':id/media')
  addMedia(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateProductMediaDto,
  ) {
    assertStaff(req);
    return this.admin.addProductMedia(id, dto);
  }

  @Post(':id/media/upload')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
        callback(new BadRequestException('Upload a JPEG, PNG, or WebP image'), false);
        return;
      }
      callback(null, true);
    },
  }))
  uploadMedia(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file?: UploadedImageFile,
  ) {
    assertStaff(req);
    if (!file) throw new BadRequestException('An image file is required');
    return this.admin.uploadProductMedia(id, file);
  }

  @Post(':id/media/reorder')
  reorderMedia(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReorderProductMediaDto,
  ) {
    assertStaff(req);
    return this.admin.reorderProductMedia(id, dto.ids);
  }

  @Patch(':id/media/:mediaId')
  updateMedia(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Param('mediaId', new ParseUUIDPipe()) mediaId: string, @Body() dto: UpdateProductMediaDto,
  ) {
    assertStaff(req);
    return this.admin.updateProductMedia(id, mediaId, dto);
  }

  @Delete(':id/media/:mediaId')
  removeMedia(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string,
    @Param('mediaId', new ParseUUIDPipe()) mediaId: string,
  ) {
    assertStaff(req);
    return this.admin.removeProductMedia(id, mediaId);
  }
}

@Controller('admin/categories')
@UseGuards(JwtAuthGuard)
export class AdminCategoriesController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    assertStaff(req);
    return this.admin.listCategories();
  }

  @Post('reorder')
  reorder(@Req() req: AuthenticatedRequest, @Body() dto: ReorderCategoriesDto) {
    assertStaff(req);
    return this.admin.reorderCategories(dto.ids);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCategoryDto) {
    assertStaff(req);
    return this.admin.createCategory(dto);
  }

  @Patch(':id')
  update(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateCategoryDto) {
    assertStaff(req);
    return this.admin.updateCategory(id, dto);
  }
}

@Controller('admin/orders')
@UseGuards(JwtAuthGuard)
export class AdminOrdersController {
  constructor(private readonly admin: AdminService, private readonly checkout: CheckoutService) {}

  @Get()
  list(
    @Req() req: AuthenticatedRequest, @Query('page') page?: string, @Query('pageSize') pageSize?: string,
    @Query('search') search?: string, @Query('status') status?: string,
    @Query('from') from?: string, @Query('to') to?: string,
  ) {
    assertStaff(req);
    return this.admin.listOrders({ page, pageSize, search, status, from, to });
  }

  @Get('reconciliation')
  reconciliation(@Req() req: AuthenticatedRequest) {
    assertAdmin(req);
    return this.admin.listPaymentsNeedingReconciliation();
  }

  @Get(':id')
  async get(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    assertStaff(req);
    const order = await this.admin.getOrder(id);
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  @Patch(':id/status')
  updateStatus(
    @Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateOrderStatusDto,
  ) {
    assertStaff(req);
    return this.admin.updateOrderStatus(id, dto.status);
  }

  @Patch(':id/cancel')
  cancel(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    assertStaff(req);
    return this.checkout.cancelOrderByStaff(req.user.sub, id);
  }
}

@Controller('admin/customers')
@UseGuards(JwtAuthGuard)
export class AdminCustomersController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list(
    @Req() req: AuthenticatedRequest, @Query('page') page?: string,
    @Query('pageSize') pageSize?: string, @Query('search') search?: string,
  ) {
    assertStaff(req);
    return this.admin.listCustomers({ page, pageSize, search });
  }

  @Get(':id')
  get(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) {
    assertStaff(req);
    return this.admin.getCustomer(id);
  }
}

@Controller('admin/analytics')
@UseGuards(JwtAuthGuard)
export class AdminAnalyticsController {
  constructor(
    private readonly admin: AdminService,
    private readonly cartAnalytics: CartAnalyticsService,
  ) {}

  @Get()
  get(@Req() req: AuthenticatedRequest) {
    assertStaff(req);
    return this.admin.analytics();
  }

  @Get('cart-activity')
  getCartActivity(
    @Req() req: AuthenticatedRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    assertStaff(req);
    return this.cartAnalytics.getAnalytics(from, to);
  }
}
