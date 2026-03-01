import apiClient from './client';
import type { LoginRequest, RegisterRequest, TokenResponse, User } from '../../types/auth.types';

export const authApi = {
  login: (data: LoginRequest) =>
    apiClient.post<TokenResponse>('/auth/login', data),

  register: (data: RegisterRequest) =>
    apiClient.post<User>('/auth/register', data),

  registerDoctor: (data: RegisterRequest & { specialty: string; license_number: string }) =>
    apiClient.post<User>('/auth/register/doctor', data),

  refresh: (refreshToken: string) =>
    apiClient.post<TokenResponse>('/auth/refresh', { refresh_token: refreshToken }),

  verifyOTP: (phone: string, code: string, purpose = 'verify_phone') =>
    apiClient.post('/auth/verify-otp', { phone, code, purpose }),

  resendOTP: (phone: string) =>
    apiClient.post('/auth/resend-otp', { phone }),

  forgotPassword: (phone: string) =>
    apiClient.post('/auth/forgot-password', { phone }),

  resetPassword: (phone: string, otp_code: string, new_password: string) =>
    apiClient.post('/auth/reset-password', { phone, otp_code, new_password }),

  setup2FA: () =>
    apiClient.post<{ provisioning_uri: string; secret: string }>('/auth/2fa/setup'),

  enable2FA: (code: string) =>
    apiClient.post('/auth/2fa/enable', { code }),

  disable2FA: (code: string) =>
    apiClient.post('/auth/2fa/disable', { code }),

  getMe: () =>
    apiClient.get<User>('/auth/me'),

  updateMe: (data: Partial<User>) =>
    apiClient.patch<User>('/auth/me', data),

  logout: () =>
    apiClient.post('/auth/logout'),
};
