import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { SESSION_MESSAGES } from '@/constants';
import { refreshSession, setAxiosToken } from '@/lib/api/axios';
import type { UpdateUserPayload, User } from '@/types/user';

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  accessToken: string | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
}

const initialState: AuthState = {
  isAuthenticated: false,
  user: null,
  accessToken: null,
  status: 'idle',
};

export const refreshAccessToken = createAsyncThunk(
  'auth/refreshAccessToken',
  async (_, { rejectWithValue }) => {
    try {
      return await refreshSession();
    } catch (error) {
      console.error('Error refreshing access token:', error);
      return rejectWithValue(SESSION_MESSAGES.EXPIRED);
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ user: User; accessToken: string }>) => {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.isAuthenticated = true;
      state.status = 'succeeded';
      setAxiosToken(action.payload.accessToken);
    },
    updateToken: (state, action: PayloadAction<string>) => {
      state.accessToken = action.payload;
      setAxiosToken(action.payload);
    },
    updateUser: (state, action: PayloadAction<UpdateUserPayload>) => {
      if (state.user) {
        state.user = {
          ...state.user,
          ...action.payload,
          worker: state.user.worker
            ? {
                ...state.user.worker,
                ...(action.payload.worker ?? {}),
              }
            : state.user.worker,
        };
      }
    },
    clearUser: state => {
      state.user = null;
      state.accessToken = null;
      state.isAuthenticated = false;
      state.status = 'failed';
      setAxiosToken(null);
    },
  },
  extraReducers: builder => {
    builder
      .addCase(refreshAccessToken.pending, state => {
        state.status = 'loading';
      })
      .addCase(refreshAccessToken.fulfilled, (state, action) => {
        const { user, accessToken } = action.payload;
        state.user = user;
        state.accessToken = accessToken;
        state.isAuthenticated = true;
        state.status = 'succeeded';
        setAxiosToken(accessToken);
      })
      .addCase(refreshAccessToken.rejected, state => {
        state.user = null;
        state.accessToken = null;
        state.isAuthenticated = false;
        state.status = 'failed';
      });
  },
});

export const { setCredentials, updateToken, updateUser, clearUser } = authSlice.actions;
export default authSlice.reducer;
