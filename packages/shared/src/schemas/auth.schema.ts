import { z } from 'zod';
import { UserRole } from '../enums';

export const phoneNumberRegex = /^01[016789]\d{7,8}$/;

export const sendOtpSchema = z.object({
  phoneNumber: z
    .string()
    .regex(phoneNumberRegex, '유효한 대한민국 휴대폰 번호(숫자만, 예: 01012345678)를 입력해 주세요.'),
});

export const verifyOtpSchema = z.object({
  phoneNumber: z.string().regex(phoneNumberRegex, '유효한 휴대폰 번호를 입력해 주세요.'),
  code: z.string().length(6, '인증번호 6자리를 입력해 주세요.').regex(/^\d{6}$/, '인증번호는 숫자 6자리입니다.'),
});

export const registerSchema = z.object({
  phoneNumber: z.string().regex(phoneNumberRegex, '유효한 휴대폰 번호를 입력해 주세요.'),
  verificationToken: z.string().min(1, '본인인증 토큰이 필요합니다.'),
  name: z.string().min(2, '이름은 2자 이상이어야 합니다.').max(50, '이름은 50자 이하여야 합니다.'),
  password: z
    .string()
    .min(8, '비밀번호는 8자 이상이어야 합니다.')
    .max(64, '비밀번호는 64자 이하여야 합니다.'),
  roles: z.array(z.nativeEnum(UserRole)).min(1, '최소 1개 이상의 역할을 선택해 주세요.'),
  consents: z.object({
    termsOfService: z.literal(true, { errorMap: () => ({ message: '서비스 이용약관 동의는 필수입니다.' }) }),
    privacyPolicy: z.literal(true, { errorMap: () => ({ message: '개인정보 처리방침 동의는 필수입니다.' }) }),
    locationService: z.literal(true, { errorMap: () => ({ message: '위치정보 이용 동의는 필수입니다.' }) }),
    marketing: z.boolean().default(false),
  }),
});

export const loginSchema = z.object({
  phoneNumber: z.string().regex(phoneNumberRegex, '유효한 휴대폰 번호를 입력해 주세요.'),
  password: z.string().min(1, '비밀번호를 입력해 주세요.'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh Token이 필요합니다.'),
});

export const updateMeSchema = z.object({
  name: z.string().min(2).max(50).optional(),
  addRole: z.nativeEnum(UserRole).optional(),
  activeRole: z.nativeEnum(UserRole).optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().email('유효한 관리자 이메일을 입력해 주세요.'),
  password: z.string().min(1, '비밀번호를 입력해 주세요.'),
});

export type SendOtpDto = z.infer<typeof sendOtpSchema>;
export type VerifyOtpDto = z.infer<typeof verifyOtpSchema>;
export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
export type UpdateMeDto = z.infer<typeof updateMeSchema>;
export type AdminLoginDto = z.infer<typeof adminLoginSchema>;
