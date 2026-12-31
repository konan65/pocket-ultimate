import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  MailPlus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addAllowedAdminEmail,
  fetchAllowedAdminEmails,
  removeAllowedAdminEmail,
} from '../../admin/authApi';

interface AllowedAdminsPanelProps {
  token: string;
  currentEmail?: string | null;
}

export const AllowedAdminsPanel: React.FC<AllowedAdminsPanelProps> = ({
  token,
  currentEmail,
}) => {
  const [emails, setEmails] = useState<string[]>([]);
  const [googleAuthConfigured, setGoogleAuthConfigured] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);

  const loadEmails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAllowedAdminEmails(token);
      setEmails(data.emails);
      setGoogleAuthConfigured(data.googleAuthConfigured);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossibile caricare la lista admin autorizzati.',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadEmails();
  }, [loadEmails]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await addAllowedAdminEmail(token, cleaned);
      setEmails(data.emails);
      setEmailInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore aggiunta email admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (email: string) => {
    const isSelf = currentEmail && email.toLowerCase() === currentEmail.toLowerCase();
    if (
      isSelf &&
      !window.confirm(
        `Stai per rimuovere la tua email (${email}). Perderai subito l’accesso tramite Google su questa sessione. Continuare?`,
      )
    ) {
      return;
    }
    setRemovingEmail(email);
    setError(null);
    try {
      const data = await removeAllowedAdminEmail(token, email);
      setEmails(data.emails);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore rimozione email admin.');
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-white">Admin autorizzati (Google)</h2>
            <p className="text-xs text-slate-400">
              Permetti ad altri referenti LSDF di accedere con un tap usando il proprio account Google/Gmail.
            </p>
          </div>
        </div>
        {googleAuthConfigured ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Accesso con Google attivo
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-200">
            <Info className="h-3.5 w-3.5" />
            In attesa di GOOGLE_CLIENT_ID
          </span>
        )}
      </div>

      {/* Status info box */}
      {googleAuthConfigured ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs leading-relaxed text-emerald-100">
          Ogni email Google/Gmail presente qui sotto può entrare su <code>#/admin</code>{' '}
          con un clic su <strong>&ldquo;Accedi con Google&rdquo;</strong> — senza password,
          app Authenticator né token GitHub. L’accesso con <strong>Password + 2FA</strong>{' '}
          resta comunque sempre attivo come backup.
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs leading-relaxed text-cyan-100">
          <div className="font-black text-cyan-200">
            Puoi già preparare la lista email ora! Per attivare il pulsante &ldquo;Accedi con Google&rdquo;:
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-cyan-100/90">
            <li>
              Crea un Client ID OAuth 2.0 (tipo <strong>Applicazione web</strong>) su{' '}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-bold text-amber-300 underline"
              >
                Google Cloud Console
                <ExternalLink className="h-3 w-3" />
              </a>{' '}
              con origine JavaScript autorizzata <code>https://konan65.github.io</code> (non serve alcun Client Secret).
            </li>
            <li>
              Dal terminale in <code>worker/</code> esegui{' '}
              <code>wrangler secret put GOOGLE_CLIENT_ID</code> e incolla il Client ID{' '}
              <code>...apps.googleusercontent.com</code>.
            </li>
            <li>
              Esegui <code>wrangler deploy</code>: il pulsante Google apparirà automaticamente.
            </li>
          </ol>
        </div>
      )}

      {/* Add form */}
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => void handleAdd(e)}>
        <div className="relative flex-1">
          <MailPlus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="compagno@gmail.com"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !emailInput.trim()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:opacity-40 sm:h-auto"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Salvataggio...
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              Aggiungi admin
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          Caricamento email autorizzate...
        </div>
      ) : emails.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-8 text-center text-xs text-slate-400">
          Nessun account Google autorizzato al momento. Aggiungi la prima email qui sopra!
        </div>
      ) : (
        <ul className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60">
          {emails.map((email) => {
            const isSelf =
              Boolean(currentEmail) && email.toLowerCase() === currentEmail?.toLowerCase();
            return (
              <li
                key={email}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate text-sm font-bold text-white">{email}</span>
                  {isSelf && (
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300 uppercase">
                      Tu
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemove(email)}
                  disabled={removingEmail === email}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-40"
                >
                  {removingEmail === email ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Rimuovi
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] text-slate-400">
        Rimuovendo un’email, quell’account Google perde immediatamente l’accesso (anche se aveva già una sessione aperta).
      </p>
    </section>
  );
};
