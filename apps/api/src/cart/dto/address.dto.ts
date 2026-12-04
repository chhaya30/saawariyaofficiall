import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
export class AddressDto {
  @IsOptional() @IsString() @MaxLength(40) label?: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) fullName!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(24) phone!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(180) line1!: string;
  @IsOptional() @IsString() @MaxLength(180) line2?: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) city!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) state!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(16) postalCode!: string;
  @IsOptional() @IsString() @MaxLength(80) country?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

export class UpdateAddressDto {
  @ValidateIf((_object, value) => value !== undefined && value !== null) @IsString() @MaxLength(40) label?: string | null;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) fullName?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(24) phone?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(180) line1?: string;
  @ValidateIf((_object, value) => value !== undefined && value !== null) @IsString() @MaxLength(180) line2?: string | null;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) city?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) state?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(16) postalCode?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsString() @IsNotEmpty() @MaxLength(80) country?: string;
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() isDefault?: boolean;
}
