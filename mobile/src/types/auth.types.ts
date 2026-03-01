export type UserRole = 'patient' | 'doctor' | 'admin' | 'pharmacist';
export type Language = 'fr' | 'ar' | 'ary';

export interface User {
  id: string;
  phone: string;
  email?: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  language_pref: Language;
  is_verified: boolean;
  is_active: boolean;
  totp_enabled: boolean;
  avatar_url?: string;
  created_at: string;
}

export interface LoginRequest {
  phone: string;
  password: string;
  totp_code?: string;
}

export interface RegisterRequest {
  phone: string;
  password: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  email?: string;
  language_pref?: Language;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  requires_2fa: boolean;
  user_id: string;
  role: UserRole;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  requires2FA: boolean;
  language: Language;
  isLoading: boolean;
  error: string | null;
}
