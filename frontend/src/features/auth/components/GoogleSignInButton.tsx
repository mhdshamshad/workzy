import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import GoogleIcon from '@/components/icons/GoogleIcon';
import { AUTH_MESSAGES, GOOGLE_CLIENT_ID } from '@/constants';
import { cn } from '@/lib/utils';
import { getInternalRedirectPath } from '@/utils/authRedirect';
import { handleApiError } from '@/utils/handleApiError';
import { redirectBasedOnRole } from '@/utils/redirectBasedOnRole';

import { useAuth } from '../hooks/useAuth';

export default function GoogleSignInButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const { googleLogin } = useAuth();

  const isConfigured = Boolean(GOOGLE_CLIENT_ID);
  const [isPending, setIsPending] = useState(false);
  const [isScriptReady, setIsScriptReady] = useState(false);
  const [hasLoadFailed, setHasLoadFailed] = useState(!isConfigured);
  const buttonContainerRef = useRef<HTMLDivElement>(null);

  const handleCredentialRef = useRef<(idToken: string) => Promise<void>>(async () => {});
  handleCredentialRef.current = async (idToken: string) => {
    setIsPending(true);
    try {
      const user = await googleLogin(idToken);
      toast.success(AUTH_MESSAGES.LOGIN_SUCCESS);
      const from = getInternalRedirectPath(location.state?.from);
      redirectBasedOnRole(user.role, navigate, from);
    } catch (error) {
      toast.error(handleApiError(error));
    } finally {
      setIsPending(false);
    }
  };

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) {
      return;
    }

    let timeoutId: number | undefined;
    let attempts = 0;

    const initializeGoogle = () => {
      const googleId = window.google?.accounts?.id;
      const container = buttonContainerRef.current;

      if (googleId && container) {
        try {
          googleId.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: response => {
              if (!response.credential) {
                toast.error('Google authentication did not return a credential.');
                return;
              }
              void handleCredentialRef.current(response.credential);
            },
          });

          const width = Math.min(400, Math.max(200, container.parentElement?.offsetWidth || 380));
          container.replaceChildren();
          googleId.renderButton(container, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'signin_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: String(width),
          });
          setIsScriptReady(true);
          return;
        } catch (error) {
          console.error('[GoogleAuth] Initialization error:', error);
          setHasLoadFailed(true);
          return;
        }
      }

      attempts += 1;
      if (attempts >= 100) {
        setHasLoadFailed(true);
        return;
      }
      timeoutId = window.setTimeout(initializeGoogle, 100);
    };

    initializeGoogle();
    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return (
    <div className="relative w-full" aria-busy={isPending}>
      <div
        ref={buttonContainerRef}
        className={cn(
          'flex min-h-11 w-full justify-center',
          !isScriptReady && 'hidden',
          isPending && 'pointer-events-none opacity-60'
        )}
      />

      {!isScriptReady && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (hasLoadFailed) {
              toast.error('Google Sign-In could not load. Please refresh and try again.');
            } else {
              toast.info('Google Sign-In is initializing. Please try again in a moment.');
            }
          }}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-input bg-background text-sm font-medium text-foreground shadow-xs transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {hasLoadFailed ? <GoogleIcon /> : <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{hasLoadFailed ? 'Google Sign-In unavailable' : 'Sign in with Google'}</span>
        </button>
      )}

      {isPending && (
        <div
          role="status"
          className="absolute inset-0 flex items-center justify-center gap-2 rounded-lg bg-background/80 text-sm font-medium text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Signing in with Google...</span>
        </div>
      )}
    </div>
  );
}
