import { useEffect, useRef, useState } from 'react';
import { CENTRAL_LOGIN_SUCCESS_REDIRECT } from '../lib/auth-handoff';

type HandoffError =
  | 'missing'
  | 'invalid'
  | 'expired'
  | 'project_mismatch'
  | 'unavailable';

type AuthHandoffCallbackProps = {
  initialError: HandoffError | null;
  verify: (() => Promise<'success' | 'invalid'>) | null;
};

const HANDOFF_ERROR_COPY: Record<HandoffError, string> = {
  missing: '引き継ぎ情報がありません。VINYL DIG公式トップページからもう一度お試しください。',
  invalid: '引き継ぎリンクの形式が正しくありません。VINYL DIG公式トップページから共通ログインをやり直してください。',
  expired: '引き継ぎリンクは無効・期限切れ・使用済みの可能性があります。VINYL DIG公式トップページから共通ログインをやり直してください。',
  project_mismatch: '認証先のSupabaseプロジェクトが一致しません。安全のためログインを中止しました。',
  unavailable: '共通ログインを利用できません。時間をおいてもう一度お試しください。',
};

export default function AuthHandoffCallback({
  initialError,
  verify,
}: AuthHandoffCallbackProps) {
  const started = useRef(false);
  const [error, setError] = useState<HandoffError | null>(initialError);

  useEffect(() => {
    if (initialError || !verify || started.current) return;
    started.current = true;
    let active = true;

    void verify().then((result) => {
      if (!active) return;
      if (result !== 'success') {
        setError('expired');
        return;
      }

      window.location.replace(CENTRAL_LOGIN_SUCCESS_REDIRECT);
    }).catch(() => {
      if (active) setError('invalid');
    });

    return () => {
      active = false;
    };
  }, [initialError, verify]);

  return (
    <main className="auth-handoff-page">
      <section className="auth-handoff-card" role={error ? 'alert' : 'status'}>
        <span className="auth-handoff-kicker">VINYL DIG · THE RECORD ROOM</span>
        <h1>{error ? 'ログインを完了できませんでした' : 'ログイン状態を確認しています'}</h1>
        <p>
          {error
            ? HANDOFF_ERROR_COPY[error]
            : '一回限りの認証情報を確認しています。画面を閉じずにお待ちください。'}
        </p>
        {error && (
          <a href="https://vinyldigstore.com/">VINYL DIG公式トップページへ戻る</a>
        )}
      </section>
    </main>
  );
}
