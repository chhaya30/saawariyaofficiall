import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class VerifyRazorpayPaymentDto {
  @IsString() @MinLength(1) @MaxLength(100)
  razorpay_order_id!: string;

  @IsString() @MinLength(1) @MaxLength(100)
  razorpay_payment_id!: string;

  @IsString() @Matches(/^[a-fA-F0-9]{64}$/)
  razorpay_signature!: string;
}
