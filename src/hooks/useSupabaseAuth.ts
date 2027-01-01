import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabaseClient, supabaseConfiguration } from '../lib/supabase';
import { validateStoredSession } from '../lib/session-validation';

export type AuthFailureDiagnostics = Readonly<{
  code: string | null;
  status: number | null;
  message: string;
}>;

function redactDiagnosticText(value: string): string {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email redacted]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[token redacted]')
    .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/gi, '[key redacted]')
    .replace(/\b(access_token|refresh_token|api[_-]?key|apikey|password|secret)\s*[:=]\s*[^,\s&;]+/gi, '$1=[redacted]')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[URL redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function getAuthFailureDiagnostics(error: unknown): AuthFailureDiagnostics {
  const candidate = error && typeof error === 'object'
    ? error as { code?: unknown; status?: unknown; message?: unknown }
    : {};
  const code = typeof candidate.code === 'string'
    ? redactDiagnosticText(candidate.code)
    : null;
  const status = typeof candidate.status === 'number' && Number.isFinite(candidate.status)
    ? candidate.status
    : null;
  const rawMessage = typeof candidate.message === 'string'
    ? candidate.message
    : error instanceof Error
      ? error.message
      : 'No error message provided';
  const diagnostics = {
    code,
    status,
    message: redactDiagnosticText(rawMessage) || 'No error message provided',
  };

  // Log only redacted fields, never the original Supabase error object.
  console.warn('[THE RECORD ROOM] Supabase Auth request failed', diagnostics);
  return diagnostics;
}

export function useSupabaseAuth(options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const client = enabled ? supabaseClient : null;
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(client !== null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<AuthFailureDiagnostics | null>(null);

  useEffect(() => {
    if (!client) {
      setSession(null);
      setIsLoading(false);
      return;
    }

    let active = true;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setError(null);
      setDiagnostics(null);
      setIsLoading(false);
    });

    void client.auth
      .getSession()
      .then(async ({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setSession(null);
          setError('保存済みのログイン状態を復元できませんでした。');
          setIsLoading(false);
          return;
        }

        const storedSession = data.session;
        if (!storedSession) {
          setSession(null);
          setIsLoading(false);
          return;
        }

        // Validate persisted credentials with Supabase before restoring the UI.
        const isValid = await validateStoredSession(client, storedSession);
        if (!active) return;
        if (isValid) {
          setSession(storedSession);
        } else {
          setSession(null);
          setError('ログイン状態が無効になりました。再度ログインしてください。');
        }
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setError('保存済みのログイン状態を確認できませんでした。再度ログインしてください。');
        setIsLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    if (!client || window.parent === window) return;

    const parentOrigin = 'https://vinyldigstore.com';
    const target = 'record-room';
    let handoffInProgress = false;

    const reply = (payload: Record<string, unknown>) => {
      window.parent.postMessage({ target, ...payload }, parentOrigin);
    };

    const handleCentralHandoff = (event: MessageEvent) => {
      if (event.origin !== parentOrigin || event.source !== window.parent) return;
      const message = event.data as {
        type?: unknown;
        target?: unknown;
        session?: { access_token?: unknown; refresh_token?: unknown };
      } | null;
      if (!message || message.target !== target) return;

      if (message.type === 'VD_CENTRAL_AUTH_PING') {
        reply({ type: 'VD_CENTRAL_AUTH_READY' });
        return;
      }
      if (message.type !== 'VD_CENTRAL_AUTH_SESSION' || handoffInProgress) return;

      const accessToken = message.session?.access_token;
      const refreshToken = message.session?.refresh_token;
      if (
        typeof accessToken !== 'string' || accessToken.length < 20 ||
        typeof refreshToken !== 'string' || refreshToken.length < 10
      ) {
        reply({ type: 'VD_CENTRAL_AUTH_RESULT', ok: false, reason: 'invalid_payload' });
        return;
      }

      handoffInProgress = true;
      void (async () => {
        try {
          const { data, error: setSessionError } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (setSessionError || !data.session) {
            throw setSessionError ?? new Error('Session handoff did not create a session.');
          }

          const { data: userData, error: userError } = await client.auth.getUser(
            data.session.access_token,
          );
          if (userError || !userData.user || userData.user.id !== data.session.user.id) {
            throw userError ?? new Error('The handed-off session could not be validated.');
          }

          setSession(data.session);
          setError(null);
          setDiagnostics(null);
          setIsLoading(false);
          reply({ type: 'VD_CENTRAL_AUTH_RESULT', ok: true, user_id: data.session.user.id });
        } catch (handoffError) {
          setDiagnostics(getAuthFailureDiagnostics(handoffError));
          setError('共通ログインの状態を引き継げませんでした。再読み込みして再度お試しください。');
          reply({ type: 'VD_CENTRAL_AUTH_RESULT', ok: false, reason: 'session_rejected' });
        } finally {
          handoffInProgress = false;
        }
      })();
    };

    window.addEventListener('message', handleCentralHandoff);
    window.parent.postMessage({ type: 'VD_CENTRAL_AUTH_READY', target }, parentOrigin);
    return () => window.removeEventListener('message', handleCentralHandoff);
  }, [client]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!client) return false;

    setIsSubmitting(true);
    setError(null);
    setDiagnostics(null);
    try {
      const { data, error: signInError } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setDiagnostics(getAuthFailureDiagnostics(signInError));
        setError('ログインできませんでした。メールアドレスとパスワードを確認してください。');
        return false;
      }

      setSession(data.session);
      setDiagnostics(null);
      return true;
    } catch (error) {
      setDiagnostics(getAuthFailureDiagnostics(error));
      setError('認証サービスに接続できませんでした。時間をおいて再度お試しください。');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [client]);

  const signOut = useCallback(async () => {
    if (!client) return false;

    setIsSubmitting(true);
    setError(null);
    setDiagnostics(null);
    try {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) {
        setDiagnostics(getAuthFailureDiagnostics(signOutError));
        setError('ログアウトできませんでした。時間をおいて再度お試しください。');
        return false;
      }
      setSession(null);
      return true;
    } catch (error) {
      setDiagnostics(getAuthFailureDiagnostics(error));
      setError('ログアウトできませんでした。時間をおいて再度お試しください。');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [client]);

  return {
    configuration: supabaseConfiguration,
    session,
    user: session?.user ?? null,
    isLoading,
    isSubmitting,
    error,
    diagnostics,
    signIn,
    signOut,
  };
}
