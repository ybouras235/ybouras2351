/**
 * Axios API client with JWT interceptors and silent token refresh.
 */
import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import * as Keychain from 'react-native-keychain';
import { store } from '../../store';
import { setAccessToken, logout } from '../../store/slices/authSlice';

const BASE_URL = process.env.API_URL ?? 'http://10.0.2.2:8000'; // 10.0.2.2 = Android emulator localhost

export const apiClient: AxiosInstance = axios.create({
  baseURL: `${BASE_URL}/api/v1`,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor: attach access token + language ──────────────────────

apiClient.interceptors.request.use(async config => {
  const state = store.getState();
  const token = state.auth.accessToken;
  const lang = state.auth.language ?? 'fr';

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['Accept-Language'] = lang;

  return config;
});

// ─── Response interceptor: silent refresh on 401 ──────────────────────────────

let isRefreshing = false;
let pendingQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

function processQueue(error: unknown, token: string | null = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token!);
    }
  });
  pendingQueue = [];
}

apiClient.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Queue this request until token is refreshed
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (token: string) => {
              originalRequest.headers = {
                ...originalRequest.headers,
                Authorization: `Bearer ${token}`,
              };
              resolve(apiClient(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Get refresh token from secure storage
        const credentials = await Keychain.getGenericPassword({ service: 'tabibma_refresh' });
        if (!credentials) throw new Error('No refresh token stored');

        const { data } = await axios.post(`${BASE_URL}/api/v1/auth/refresh`, {
          refresh_token: credentials.password,
        });

        const newAccessToken: string = data.access_token;
        const newRefreshToken: string = data.refresh_token;

        // Store new tokens
        store.dispatch(setAccessToken(newAccessToken));
        await Keychain.setGenericPassword('refresh_token', newRefreshToken, {
          service: 'tabibma_refresh',
        });

        processQueue(null, newAccessToken);

        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${newAccessToken}`,
        };
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        store.dispatch(logout());
        await Keychain.resetGenericPassword({ service: 'tabibma_refresh' });
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
