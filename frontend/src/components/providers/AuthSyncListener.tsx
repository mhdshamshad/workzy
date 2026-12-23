import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { setAxiosToken, type RefreshResponse } from '@/lib/api/axios';
import { AUTH_CHANNEL, broadcastLogout } from '@/lib/auth-channel';
import { queryClient } from '@/lib/react-query/queryClient';
import { useAppDispatch } from '@/store/hooks';
import { clearUser, setCredentials } from '@/store/slices/authSlice';

export default function AuthSyncListener() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    const handleLogout = () => {
      dispatch(clearUser());
      setAxiosToken(null);
      queryClient.clear();

      const pathname = window.location.pathname;
      if (!pathname.startsWith('/login') && !pathname.startsWith('/register')) {
        navigate('/login', { replace: true });
      }
    };

    const channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(AUTH_CHANNEL) : null;
    if (channel) {
      channel.onmessage = () => handleLogout();
    }

    const handleRefreshed = (e: Event) => {
      const customEvent = e as CustomEvent<RefreshResponse>;
      if (customEvent.detail?.accessToken && customEvent.detail?.user) {
        dispatch(setCredentials(customEvent.detail));
      }
    };

    const handleLocalLogout = () => {
      handleLogout();
      broadcastLogout();
    };

    const handleBlocked = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: string }>;
      const message = customEvent.detail?.message || 'This account is blocked by Admin.';
      toast.error(message);
      handleLogout();
      broadcastLogout();
    };

    window.addEventListener('auth:refreshed', handleRefreshed);
    window.addEventListener('auth:logout', handleLocalLogout);
    window.addEventListener('auth:blocked', handleBlocked);

    return () => {
      channel?.close();
      window.removeEventListener('auth:refreshed', handleRefreshed);
      window.removeEventListener('auth:logout', handleLocalLogout);
      window.removeEventListener('auth:blocked', handleBlocked);
    };
  }, [dispatch, navigate]);

  return null;
}
