import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      locale?: string;
      width?: number;
    },
  ) => void;
}

interface GoogleWindow {
  google?: {
    accounts?: {
      id?: GoogleAccountsIdApi;
    };
  };
}

const GSI_SCRIPT_ID = 'google-gsi-script';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiLoadPromise: Promise<GoogleAccountsIdApi> | null = null;

function loadGoogleGsiScript(): Promise<GoogleAccountsIdApi> {
  const win = window as unknown as GoogleWindow;
  if (win.google?.accounts?.id) {
    return Promise.resolve(win.google.accounts.id);
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<GoogleAccountsIdApi>((resolve, reject) => {
    const finish = () => {
      const api = (window as unknown as GoogleWindow).google?.accounts?.id;
      if (api) {
        resolve(api);
      } else {
        gsiLoadPromise = null;
        reject(new Error('Libreria Google Sign-In non disponibile.'));
      }
    };

    const existing = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if ((window as unknown as GoogleWindow).google?.accounts?.id) {
        finish();
        return;
      }
      existing.addEventListener('load', finish, { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiLoadPromise = null;
          reject(
            new Error(
              'Impossibile caricare Google Sign-In (controlla eventuali ad-blocker o estensioni privacy).',
            ),
          );
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.id = GSI_SCRIPT_ID;
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finish;
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(
        new Error(
          'Impossibile caricare Google Sign-In (controlla eventuali ad-blocker o estensioni privacy).',
        ),
      );
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

interface GoogleSignInButtonProps {
  clientId: string;
  disabled?: boolean;
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  clientId,
  disabled = false,
  onCredential,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    loadGoogleGsiScript()
      .then((api) => {
        if (cancelled || !containerRef.current) return;
        api.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              onCredentialRef.current(response.credential);
            } else {
              onErrorRef.current?.('Google non ha restituito un token valido. Riprova.');
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        containerRef.current.innerHTML = '';
        api.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          locale: 'it',
          width: 300,
        });
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Impossibile caricare il pulsante Accedi con Google.';
        setLoadError(msg);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (loadError) {
    return (
      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-center text-[11px] text-amber-200">
        {loadError}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-2">
      {loading && (
        <div className="inline-flex items-center gap-2 py-2 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          Caricamento accesso Google...
        </div>
      )}
      <div
        ref={containerRef}
        className={`flex min-h-[44px] items-center justify-center transition ${
          disabled ? 'pointer-events-none opacity-50' : ''
        }`}
      />
    </div>
  );
};
