(function () {
  'use strict';

  function boot() {
    if (!window.supabase || !window.supabase.createClient) {
      document.querySelectorAll('.vd-central-auth .vd-auth-status').forEach(function (status) {
        status.textContent = '認証ライブラリを読み込めませんでした（Supabase CDN）。通信制限または最適化設定をご確認ください。';
      });
      return;
    }

    document.querySelectorAll('.vd-central-auth').forEach(function (root) {
      var cfg;
      try { cfg = JSON.parse(root.getAttribute('data-vd-config') || '{}'); }
      catch (error) { cfg = {}; }

      var status = root.querySelector('.vd-auth-status');
      var form = root.querySelector('.vd-auth-form');
      var account = root.querySelector('.vd-auth-account');
      var emailLabel = root.querySelector('.vd-auth-email');
      var continueButton = root.querySelector('.vd-auth-continue');
      var logoutButton = root.querySelector('.vd-auth-logout');
      if (!cfg.supabaseUrl || !cfg.publishableKey || !cfg.recordRoomUrl || !cfg.ssoFunction || !cfg.signoutFunction) {
        status.textContent = '設定情報が不足しています。WordPressの認証設定を保存し直してください。';
        return;
      }

      var client;
      try {
        client = window.supabase.createClient(cfg.supabaseUrl, cfg.publishableKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
      } catch (error) {
        status.textContent = 'Supabaseクライアントを初期化できませんでした。設定値を確認してください。';
        return;
      }

      var currentSession = null;
      var statusOverride = '';

      function showMessage(message) { status.textContent = message; }
      function render(session) {
        currentSession = session || null;
        form.hidden = !!session;
        account.hidden = !session;
        emailLabel.textContent = session && session.user ? session.user.email : '';
        if (!session) {
          status.textContent = statusOverride || 'メールアドレスとパスワードでログインしてください。';
        } else {
          status.textContent = statusOverride || 'ログイン中です。共通ログインを有効化すると4サービスを利用できます。';
        }
      }

      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var data = new FormData(form);
        var email = String(data.get('email') || '').trim();
        var password = String(data.get('password') || '');
        if (!email || !password) return;
        statusOverride = '';
        showMessage('ログインしています…');
        var submitButton = form.querySelector('button[type=submit]');
        if (submitButton) submitButton.disabled = true;
        try {
          var result = await client.auth.signInWithPassword({ email: email, password: password });
          if (result.error) {
            showMessage('ログインできませんでした。入力内容またはSupabaseの認証設定を確認してください。');
            return;
          }
          render(result.data.session);
        } catch (error) {
          showMessage('認証サーバーに接続できませんでした。通信環境を確認して再度お試しください。');
        } finally {
          if (submitButton) submitButton.disabled = false;
        }
      });

      continueButton.addEventListener('click', async function () {
        if (!currentSession || !currentSession.access_token) return;
        var popup = window.open('about:blank', '_blank');
        if (!popup) {
          showMessage('ポップアップがブロックされました。許可してからもう一度お試しください。');
          return;
        }
        try { popup.opener = null; } catch (error) {}
        continueButton.disabled = true;
        statusOverride = '';
        showMessage('一回限りの共通ログイン情報を準備しています…');
        try {
          var response = await fetch(cfg.ssoFunction, {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + currentSession.access_token,
              apikey: cfg.publishableKey,
              'Content-Type': 'application/json'
            },
            body: '{}',
            credentials: 'omit',
            cache: 'no-store'
          });
          var payload = await response.json().catch(function () { return {}; });
          if (!response.ok || !payload || typeof payload.token_hash !== 'string' || payload.type !== 'magiclink') {
            throw new Error('The sign-in handoff was rejected.');
          }
          var target = new URL(cfg.recordRoomUrl);
          target.hash = new URLSearchParams({ token_hash: payload.token_hash }).toString();
          popup.location.replace(target.toString());
          showMessage('別タブで共通ログインを確認しています。THE RECORD ROOMの画面が開いたら、4サービスのリンクを利用できます。');
        } catch (error) {
          try { popup.close(); } catch (closeError) {}
          showMessage('共通ログインの引き渡しに失敗しました。時間をおいて再度お試しください。');
        } finally {
          continueButton.disabled = false;
        }
      });

      logoutButton.addEventListener('click', async function () {
        if (!currentSession || !currentSession.access_token) return;
        logoutButton.disabled = true;
        continueButton.disabled = true;
        showMessage('VINYL DIG全体からログアウトしています…');
        var stage = 'request';
        try {
          var response = await fetch(cfg.signoutFunction, {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + currentSession.access_token,
              apikey: cfg.publishableKey,
              'Content-Type': 'application/json'
            },
            body: '{}',
            credentials: 'omit',
            cache: 'no-store'
          });
          stage = 'response';
          var responseText = await response.text();
          var alreadyRevoked = response.status === 401;
          if (!response.ok && !alreadyRevoked) {
            showMessage('中央ログアウトに失敗しました（HTTP ' + response.status + '）。' + responseText.slice(0, 180));
            return;
          }
          stage = 'local-cleanup';
          try { await client.auth.signOut({ scope: 'local' }); } catch (localError) {}
          statusOverride = alreadyRevoked
            ? 'このセッションはSupabase側で既に無効です。WordPress側のログアウトを完了しました。'
            : '中央ログアウトを受け付けました。各サービスの認証更新を停止しました。発行済みアクセストークンは有効期限まで残る場合があります。';
          render(null);
        } catch (error) {
          var detail = error && error.message ? error.message : String(error || 'unknown');
          showMessage('全体ログアウト処理でエラー（' + stage + '）：' + detail.slice(0, 180));
        } finally {
          logoutButton.disabled = false;
          continueButton.disabled = false;
        }
      });

      client.auth.getSession().then(function (result) {
        if (result.error) {
          showMessage('アカウント状態を確認できませんでした。ページを再読み込みしてください。');
          return;
        }
        render(result.data.session);
      }).catch(function () {
        showMessage('Supabaseに接続できませんでした。通信環境を確認してください。');
      });

      client.auth.onAuthStateChange(function (_event, session) { render(session); });
    });
  }

  function loadSupabase() {
    if (window.supabase && window.supabase.createClient) { boot(); return; }
    var script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js';
    script.async = true;
    script.onload = boot;
    script.onerror = function () {
      document.querySelectorAll('.vd-central-auth .vd-auth-status').forEach(function (status) {
        status.textContent = '認証ライブラリの取得に失敗しました。CDNへの接続を確認してください。';
      });
    };
    document.head.appendChild(script);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadSupabase, { once: true });
  } else {
    loadSupabase();
  }
})();
