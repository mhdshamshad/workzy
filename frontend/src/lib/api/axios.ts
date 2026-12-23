import axios, { AxiosError, type AxiosRequestConfig } from 'axios';

import { AUTH_API, HOST } from '@/constants';
import type { User } from '@/types/user';

import { ApiError } from './apiError';

const baseURL = import.meta.env.MODE === 'development' ? `${HOST}` : '';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

const refreshApi = axios.create({
  baseURL,
  withCredentials: true,
});

const PUBLIC_URLS = new Set<string>([
  AUTH_API.LOGIN,
  AUTH_API.GOOGLE,
  AUTH_API.REGISTER,
  AUTH_API.VERIFY_OTP,
  AUTH_API.RESEND_OTP,
  AUTH_API.FORGOT_PASSWORD,
  AUTH_API.RESET_PASSWORD,
]);

let accessToken: string | null = null;

export function setAxiosToken(token: string | null) {
  accessToken = token;
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
}

export interface RefreshResponse {
  accessToken: string;
  user: User;
}

let refreshPromise: Promise<RefreshResponse> | null = null;

export function refreshSession(): Promise<RefreshResponse> {
  refreshPromise ??= refreshApi
    .post<RefreshResponse | { success: boolean; data: RefreshResponse }>(
      AUTH_API.REFRESH_TOKEN,
      {},
      { withCredentials: true }
    )
    .then(response => {
      const resPayload = response.data;
      const refreshData =
        resPayload && typeof resPayload === 'object' && 'data' in resPayload && resPayload.data
          ? (resPayload.data as RefreshResponse)
          : (resPayload as RefreshResponse);

      setAxiosToken(refreshData.accessToken);
      return refreshData;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

api.interceptors.request.use(
  config => {
    if (accessToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  error => Promise.reject(error)
);

const isBlockedMessage = (message?: string): boolean => {
  const lower = message?.toLowerCase();
  return Boolean(lower?.includes('blocked') || lower?.includes('suspended'));
};

api.interceptors.response.use(
  res => res,

  async (error: AxiosError) => {
    const originalConfig = error.config as (AxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (
      error.response?.status === 401 &&
      originalConfig &&
      !PUBLIC_URLS.has(originalConfig.url ?? '')
    ) {
      if (originalConfig._retry) {
        window.dispatchEvent(new Event('auth:logout'));
      } else {
        originalConfig._retry = true;

        const sentToken = originalConfig.headers?.Authorization;
        if (accessToken && sentToken !== `Bearer ${accessToken}`) {
          originalConfig.headers = originalConfig.headers || {};
          originalConfig.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalConfig);
        }

        try {
          const refreshData = await refreshSession();
          window.dispatchEvent(new CustomEvent('auth:refreshed', { detail: refreshData }));

          originalConfig.headers = originalConfig.headers || {};
          originalConfig.headers.Authorization = `Bearer ${refreshData.accessToken}`;

          return api(originalConfig);
        } catch (refreshError) {
          const refreshStatus = axios.isAxiosError(refreshError)
            ? refreshError.response?.status
            : undefined;
          const axiosErr = refreshError as AxiosError<{
            message?: string;
            errors?: Array<{ field: string; messages: string }>;
          }>;
          const backendMessage = axiosErr.response?.data?.message;
          const backendErrors = axiosErr.response?.data?.errors;

          if (refreshStatus === 403 && isBlockedMessage(backendMessage)) {
            window.dispatchEvent(
              new CustomEvent('auth:blocked', {
                detail: { message: backendMessage || 'This account is blocked by Admin.' },
              })
            );
          } else if (refreshStatus === 401 || refreshStatus === 403) {
            window.dispatchEvent(new Event('auth:logout'));
          }

          return Promise.reject(
            new ApiError(refreshStatus ?? 500, backendMessage ?? 'Session expired', backendErrors)
          );
        }
      }
    }

    const status = error.response?.status ?? 503;
    const responseData = error.response?.data as
      | { message?: string; errors?: Array<{ field: string; messages: string }> }
      | undefined;
    const backendMessage = responseData?.message;
    const backendErrors = responseData?.errors;

    if (status === 403 && isBlockedMessage(backendMessage)) {
      window.dispatchEvent(
        new CustomEvent('auth:blocked', {
          detail: { message: backendMessage || 'This account is blocked by Admin.' },
        })
      );
    }

    let finalMessage = backendMessage;
    if (!finalMessage) {
      if (!error.response) {
        if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
          finalMessage = 'The server took too long to respond. Please try again later.';
        } else {
          finalMessage = 'Service is not responding. Please try again later.';
        }
      } else if (status === 502 || status === 503 || status === 504) {
        finalMessage = 'Service is temporarily unavailable. Please try again later.';
      } else {
        finalMessage = error.message || 'An unexpected error occurred. Please try again.';
      }
    }

    return Promise.reject(new ApiError(status, finalMessage, backendErrors));
  }
);

export default api;
