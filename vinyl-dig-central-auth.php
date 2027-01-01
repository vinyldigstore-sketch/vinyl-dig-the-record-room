<?php
/**
 * Plugin Name: VINYL DIG Central Auth
 * Description: Central email/password sign-in and secure shared-session handoff for VINYL DIG services.
 * Version: 0.1.13
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * Author: VINYL DIG
 */
if (!defined('ABSPATH')) { exit; }

final class Vinyl_Dig_Central_Auth {
    const VERSION = '0.1.13';
    const OPTION = 'vinyl_dig_central_auth_settings';
    const HANDOFF_URL = 'https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/auth/handoff';

    public static function init() {
        add_action('admin_menu', [__CLASS__, 'admin_menu']);
        add_action('admin_init', [__CLASS__, 'register_settings']);
        add_shortcode('vinyl_dig_account', [__CLASS__, 'shortcode']);
        add_action('wp_enqueue_scripts', [__CLASS__, 'register_assets']);
        add_action('wp_head', [__CLASS__, 'capture_homepage_handoff'], 0);
    }

    public static function defaults() {
        return [
            'supabase_url' => 'https://jogisbfsyjeqxduaebhy.supabase.co',
            'publishable_key' => 'sb_publishable_pSkU62wy-HysJsXveZL8TQ_zrE7XYHE',
            'record_room_url' => self::HANDOFF_URL,
        ];
    }

    public static function settings() {
        $settings = wp_parse_args(get_option(self::OPTION, []), self::defaults());
        if (empty($settings['publishable_key'])) {
            $settings['publishable_key'] = self::defaults()['publishable_key'];
        }
        return $settings;
    }

    public static function register_settings() {
        register_setting('vinyl_dig_central_auth', self::OPTION, [
            'type' => 'array',
            'sanitize_callback' => [__CLASS__, 'sanitize_settings'],
            'default' => self::defaults(),
        ]);
    }

    public static function sanitize_settings($input) {
        $defaults = self::defaults();
        $url = isset($input['supabase_url']) ? esc_url_raw(trim($input['supabase_url'])) : $defaults['supabase_url'];
        $key = isset($input['publishable_key']) ? trim(sanitize_text_field($input['publishable_key'])) : '';
        $room = isset($input['record_room_url']) ? esc_url_raw(trim($input['record_room_url'])) : $defaults['record_room_url'];
        if ($url !== $defaults['supabase_url']) $url = $defaults['supabase_url'];
        if ($room !== self::HANDOFF_URL) $room = self::HANDOFF_URL;
        if ($key === '') $key = $defaults['publishable_key'];
        if (!preg_match('/^sb_publishable_[A-Za-z0-9_-]+$/', $key)) $key = $defaults['publishable_key'];
        return ['supabase_url' => $url, 'publishable_key' => $key, 'record_room_url' => $room];
    }

    public static function admin_menu() {
        add_options_page('VINYL DIG Central Auth', 'VINYL DIG Auth', 'manage_options', 'vinyl-dig-central-auth', [__CLASS__, 'settings_page']);
    }

    public static function settings_page() {
        if (!current_user_can('manage_options')) return;
        $settings = self::settings(); ?>
        <div class="wrap"><h1>VINYL DIG Central Auth</h1>
        <p>Supabaseの公開キーのみを設定してください。Secret / service_roleキーは入力しないでください。</p>
        <form method="post" action="options.php"><?php settings_fields('vinyl_dig_central_auth'); ?>
        <table class="form-table">
          <tr><th scope="row">Supabase URL</th><td><input class="regular-text" readonly value="<?php echo esc_attr($settings['supabase_url']); ?>"></td></tr>
          <tr><th scope="row">Publishable key</th><td><input class="regular-text" name="<?php echo esc_attr(self::OPTION); ?>[publishable_key]" value="<?php echo esc_attr($settings['publishable_key']); ?>" autocomplete="off"><p class="description">sb_publishable_ で始まる公開キー。</p></td></tr>
          <tr><th scope="row">Shared-session handoff URL</th><td><input class="regular-text" readonly value="<?php echo esc_attr(self::HANDOFF_URL); ?>"><p class="description">THE RECORD ROOMの一回限りの認証ページでGitHub Pages側の共通セッションを作成します。</p></td></tr>
        </table>
        <?php submit_button(); ?></form><hr><p>固定ページに <code>[vinyl_dig_account]</code> を配置すると中央ログイン画面を表示します。</p></div>
        <?php
    }

    public static function capture_homepage_handoff() {
        if (is_admin() || !is_front_page()) return;
        ?>
        <script id="vd-central-auth-handoff-capture">
        (function () {
            try {
                var params = new URLSearchParams(window.location.hash.slice(1));
                var raw = params.get('vd_session');
                if (!raw) return;

                // Remove the one-time handoff from the address bar and current history entry immediately.
                window.history.replaceState(window.history.state, document.title, window.location.pathname + window.location.search);

                var session = JSON.parse(raw);
                if (!session || typeof session.access_token !== 'string' ||
                    typeof session.refresh_token !== 'string' ||
                    session.access_token.length < 20 || session.access_token.length > 8192 ||
                    session.refresh_token.length < 10 || session.refresh_token.length > 2048) {
                    return;
                }
                window.__VD_CENTRAL_SESSION__ = {
                    access_token: session.access_token,
                    refresh_token: session.refresh_token
                };
            } catch (error) {
                // Never log or expose session credentials.
            }
        })();
        </script>
        <?php
    }

    public static function register_assets() {
        wp_register_script('vd-central-auth', plugins_url('assets/central-auth.js', __FILE__), [], self::VERSION, true);
    }

    public static function service_links() {
        return [
            ['label' => 'MY RECORD COLLECTION', 'url' => 'https://vinyldigstore-sketch.github.io/my-dj-room/'],
            ['label' => 'THE RECORD ROOM', 'url' => 'https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/'],
            ['label' => 'VINYL DIG WORLD MAP', 'url' => 'https://vinyldigstore-sketch.github.io/kyoto-record-map/world/'],
            ['label' => 'VINYL DIG COMMUNITY', 'url' => 'https://vinyldigstore-sketch.github.io/vinyl-dig-community/'],
        ];
    }

    public static function shortcode() {
        $settings = self::settings();
        if (empty($settings['publishable_key'])) {
            return current_user_can('manage_options')
                ? '<p>VINYL DIG Auth設定でSupabase Publishable keyを登録してください。</p>'
                : '<p>アカウント機能は現在準備中です。</p>';
        }
        wp_enqueue_script('vd-central-auth');
        $config = [
            'supabaseUrl' => $settings['supabase_url'],
            'publishableKey' => $settings['publishable_key'],
            'recordRoomUrl' => self::HANDOFF_URL,
            'homeUrl' => home_url('/'),
            'ssoFunction' => $settings['supabase_url'] . '/functions/v1/record-room-sso',
            'signoutFunction' => $settings['supabase_url'] . '/functions/v1/central-global-signout',
            'services' => self::service_links(),
        ];
        ob_start(); ?>
        <section class="vd-central-auth" aria-label="VINYL DIG account" data-vd-config="<?php echo esc_attr(wp_json_encode($config)); ?>">
          <div class="vd-auth-status" role="status" aria-live="polite">アカウント情報を確認しています…</div>
          <form class="vd-auth-form" autocomplete="on">
            <label>メールアドレス<input type="email" name="email" autocomplete="email" required></label>
            <label>パスワード<input type="password" name="password" autocomplete="current-password" minlength="6" required></label>
            <button type="submit">LOGIN</button>
          </form>
          <div class="vd-auth-account" hidden>
            <p class="vd-auth-email"></p>
            <button type="button" class="vd-auth-continue">4サービス共通ログインを有効化</button>
            <p class="vd-auth-help">「4サービス共通ログイン」を押すと公式トップページへ戻り、4つの埋め込みサービスへログイン状態を引き継ぎます。</p>
            <nav class="vd-auth-services" aria-label="VINYL DIG services">
              <a href="https://vinyldigstore-sketch.github.io/my-dj-room/" target="_blank" rel="noopener noreferrer">MY RECORD COLLECTION ↗</a>
              <a href="https://vinyldigstore-sketch.github.io/vinyl-dig-the-record-room/" target="_blank" rel="noopener noreferrer">THE RECORD ROOM ↗</a>
              <a href="https://vinyldigstore-sketch.github.io/kyoto-record-map/world/" target="_blank" rel="noopener noreferrer">VINYL DIG WORLD MAP ↗</a>
              <a href="https://vinyldigstore-sketch.github.io/vinyl-dig-community/" target="_blank" rel="noopener noreferrer">VINYL DIG COMMUNITY ↗</a>
            </nav>
            <button type="button" class="vd-auth-logout">中央ログアウト</button>
          </div>
          <p class="vd-auth-note">認証はSupabaseで行います。パスワードやSecret / service_roleキーをWordPressには保存しません。4サービスの共通セッションは同じブラウザー内で利用してください。</p>
          <p class="vd-auth-note">ログアウト時はSupabaseの全セッションの更新トークンを無効化します。既に発行済みのアクセストークンは有効期限まで残る場合があり、各アプリの表示が即時に切り替わらないことがあります。</p>
        </section>
        <?php return ob_get_clean();
    }
}
Vinyl_Dig_Central_Auth::init();
