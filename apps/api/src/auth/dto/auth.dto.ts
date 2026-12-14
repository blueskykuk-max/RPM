import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { UserRole } from '@rpm/shared';

const PHONE_REGEX = /^01[016789]\d{7,8}$/;

export class SendOtpDto {
  @ApiProperty({ example: '01012345678' })
  @IsString()
  @Matches(PHONE_REGEX, { message: '유효한 대한민국 휴대폰 번호(숫자만)를 입력해 주세요.' })
  phoneNumber: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '01012345678' })
  @IsString()
  @Matches(PHONE_REGEX, { message: '유효한 휴대폰 번호를 입력해 주세요.' })
  phoneNumber: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6, { message: '인증번호는 6자리여야 합니다.' })
  @Matches(/^\d{6}$/, { message: '인증번호는 숫자 6자리입니다.' })
  code: string;
}

export class RegisterConsentsDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  termsOfService: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  privacyPolicy: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  locationService: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  marketing?: boolean;
}

export class RegisterDto {
  @ApiProperty({ example: '01012345678' })
  @IsString()
  @Matches(PHONE_REGEX, { message: '유효한 휴대폰 번호를 입력해 주세요.' })
  phoneNumber: string;

  @ApiProperty({ example: 'verified-token-hex' })
  @IsString()
  @IsNotEmpty({ message: '본인인증 토큰이 필요합니다.' })
  verificationToken: string;

  @ApiProperty({ example: '홍길동' })
  @IsString()
  @MinLength(2, { message: '이름은 2자 이상이어야 합니다.' })
  name: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @MinLength(8, { message: '비밀번호는 8자 이상이어야 합니다.' })
  password: string;

  @ApiProperty({ enum: UserRole, isArray: true, example: [UserRole.WORKER] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(UserRole, { each: true })
  roles: UserRole[];

  @ApiProperty({ type: RegisterConsentsDto })
  @ValidateNested()
  @Type(() => RegisterConsentsDto)
  consents: RegisterConsentsDto;
}

export class LoginDto {
  @ApiProperty({ example: '01012345678' })
  @IsString()
  @Matches(PHONE_REGEX, { message: '유효한 휴대폰 번호를 입력해 주세요.' })
  phoneNumber: string;

  @ApiProperty({ example: 'Password123!' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class UpdateMeDto {
  @ApiPropertyOptional({ example: '김철수' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ enum: UserRole, description: '추가할 역할' })
  @IsOptional()
  @IsEnum(UserRole)
  addRole?: UserRole;

  @ApiPropertyOptional({ enum: UserRole, description: '활성 전환할 역할 모드' })
  @IsOptional()
  @IsEnum(UserRole)
  activeRole?: UserRole;
}

export class AdminLoginDto {
  @ApiProperty({ example: 'admin@rpm.local' })
  @IsEmail({}, { message: '유효한 관리자 이메일을 입력해 주세요.' })
  email: string;

  @ApiProperty({ example: 'Admin1234!' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class SocialMockProfileDto {
  @ApiProperty({ example: 'kakao_demo_1001' })
  @IsString()
  @IsNotEmpty()
  socialId: string;

  @ApiProperty({ example: '김카카오' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiPropertyOptional({ example: 'demo@kakao.com' })
  @IsOptional()
  @IsString()
  email?: string;
}

export class SocialLoginStubDto {
  @ApiProperty({ example: 'oauth-auth-code-sample' })
  @IsString()
  @IsNotEmpty()
  authorizationCode: string;

  @ApiPropertyOptional({ type: SocialMockProfileDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SocialMockProfileDto)
  mockProfile?: SocialMockProfileDto;
}

export class CompleteSocialRegistrationDto {
  @ApiProperty({ description: '소셜 로그인 1단계에서 발급받은 임시 가입 토큰' })
  @IsString()
  @IsNotEmpty()
  socialSignupToken: string;

  @ApiProperty({ example: '01012345678' })
  @IsString()
  @Matches(PHONE_REGEX, { message: '유효한 휴대폰 번호를 입력해 주세요.' })
  phoneNumber: string;

  @ApiProperty({ description: '휴대폰 OTP 본인인증 완료 토큰' })
  @IsString()
  @IsNotEmpty({ message: '휴대폰 본인인증 토큰이 필요합니다.' })
  verificationToken: string;

  @ApiProperty({ example: '김카카오' })
  @IsString()
  @MinLength(2, { message: '이름은 2자 이상이어야 합니다.' })
  name: string;

  @ApiProperty({ enum: UserRole, isArray: true, example: [UserRole.WORKER] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(UserRole, { each: true })
  roles: UserRole[];

  @ApiProperty({ type: RegisterConsentsDto })
  @ValidateNested()
  @Type(() => RegisterConsentsDto)
  consents: RegisterConsentsDto;
}

export class OAuthExchangeDto {
  @ApiProperty({ description: 'OAuth 콜백에서 전달받은 1회성 교환 코드' })
  @IsString()
  @IsNotEmpty({ message: 'OAuth 교환 코드가 필요합니다.' })
  exchangeCode: string;
}

export class GoogleIdTokenDto {
  @ApiProperty({ description: 'Google Identity Services(One Tap / 계정 선택기)에서 발급받은 ID Token (credential)' })
  @IsString()
  @IsNotEmpty({ message: 'Google ID 토큰이 필요합니다.' })
  idToken: string;
}
