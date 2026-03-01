import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { AuthState, User, Language } from '../../types/auth.types';

const initialState: AuthState = {
  user: null,
  accessToken: null,
  isAuthenticated: false,
  requires2FA: false,
  language: 'fr',
  isLoading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user: User; accessToken: string }>
    ) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.isAuthenticated = true;
      state.requires2FA = false;
      state.error = null;
    },
    setAccessToken(state, action: PayloadAction<string>) {
      state.accessToken = action.payload;
    },
    setRequires2FA(state, action: PayloadAction<boolean>) {
      state.requires2FA = action.payload;
    },
    setLanguage(state, action: PayloadAction<Language>) {
      state.language = action.payload;
      if (state.user) {
        state.user.language_pref = action.payload;
      }
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
    updateUser(state, action: PayloadAction<Partial<User>>) {
      if (state.user) {
        state.user = { ...state.user, ...action.payload };
      }
    },
    logout(state) {
      state.user = null;
      state.accessToken = null;
      state.isAuthenticated = false;
      state.requires2FA = false;
      state.error = null;
    },
  },
});

export const {
  setCredentials,
  setAccessToken,
  setRequires2FA,
  setLanguage,
  setLoading,
  setError,
  updateUser,
  logout,
} = authSlice.actions;

export default authSlice.reducer;
