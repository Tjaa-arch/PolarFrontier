package ru.polarfrontier.rts;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public final class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String FULLSCREEN_STAGE_JS =
            "(function(){"
            + "var st=document.getElementById('pf-fullbleed');"
            + "if(!st){st=document.createElement('style');st.id='pf-fullbleed';"
            + "st.textContent='html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;}"
            + "#stage{position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100%!important;height:100%!important;}';"
            + "(document.head||document.documentElement).appendChild(st);}"
            + "if(typeof resize==='function'){resize();"
            + "if(typeof ready!=='undefined'&&ready&&typeof draw==='function')draw();}"
            + "})();";
    private WebView game;
    private PolarLAN lan;
    private float cutoutL, cutoutT, cutoutR, cutoutB;

    private String cutoutJs() {
        return String.format(Locale.US,
                "if(typeof window.__pfSetCutout==='function')window.__pfSetCutout(%.1f,%.1f,%.1f,%.1f);",
                cutoutL, cutoutT, cutoutR, cutoutB);
    }

    private static String mime(String name) {
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "js": case "mjs": return "application/javascript";
            case "ttf": return "font/ttf";
            case "woff2": return "font/woff2";
            case "json": return "application/json";
            case "webp": return "image/webp";
            case "svg": return "image/svg+xml";
            case "wasm": return "application/wasm";
            case "mp3": return "audio/mpeg";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "m4a": return "audio/mp4";
            default:
                String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return mime == null ? "application/octet-stream" : mime;
        }
    }

    // Resolve only names inside the APK. No HTTP client or file access.
    private final class GameFiles extends WebViewClient {
        private final AssetManager files;

        GameFiles(AssetManager files) {
            this.files = files;
        }

        @Override public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(FULLSCREEN_STAGE_JS + cutoutJs(), null);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return true;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if ("GET".equals(request.getMethod()) && "https".equals(url.getScheme())
                    && HOST.equals(url.getAuthority()) && path != null && path.startsWith("/")
                    && !path.contains("..") && !path.contains("\\") && path.indexOf(0) < 0) {
                try {
                    String name = path.substring(1);
                    String type = mime(name);
                    String charset = type.startsWith("text/") || type.equals("application/javascript")
                            || type.equals("application/json") ? "UTF-8" : null;
                    Map<String, String> reqHeaders = request.getRequestHeaders();
                    String range = reqHeaders != null ? reqHeaders.get("Range") : null;
                    if (range == null && reqHeaders != null) range = reqHeaders.get("range");
                    if (range != null && range.startsWith("bytes=") && type.startsWith("audio/")) {
                        ByteArrayOutputStream buf = new ByteArrayOutputStream();
                        try (InputStream in = files.open(name, AssetManager.ACCESS_STREAMING)) {
                            byte[] chunk = new byte[16384];
                            int n;
                            while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
                        }
                        byte[] bytes = buf.toByteArray();
                        String spec = range.substring(6).trim();
                        int dash = spec.indexOf('-');
                        if (dash >= 0 && bytes.length > 0) {
                            String a = spec.substring(0, dash).trim();
                            String b = spec.substring(dash + 1).trim();
                            int start = a.isEmpty() ? Math.max(0, bytes.length - Integer.parseInt(b)) : Integer.parseInt(a);
                            int end = (a.isEmpty() || b.isEmpty()) ? bytes.length - 1 : Math.min(bytes.length - 1, Integer.parseInt(b));
                            if (start >= 0 && start <= end && start < bytes.length) {
                                int len = end - start + 1;
                                Map<String, String> headers = new HashMap<>();
                                headers.put("Accept-Ranges", "bytes");
                                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + bytes.length);
                                headers.put("Content-Length", String.valueOf(len));
                                return new WebResourceResponse(type, null, 206, "Partial Content",
                                        headers, new ByteArrayInputStream(bytes, start, len));
                            }
                        }
                    }
                    InputStream body = files.open(name, AssetManager.ACCESS_STREAMING);
                    return new WebResourceResponse(type, charset, body);
                } catch (IOException missing) {
                    // An absent asset must not fall through to a network request.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    null, new ByteArrayInputStream(new byte[0]));
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }
        window.getDecorView().setPadding(0, 0, 0, 0);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(9, 20, 35));
        frame.setPadding(0, 0, 0, 0);
        frame.setFitsSystemWindows(false);
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(9, 20, 35));
        game.setPadding(0, 0, 0, 0);
        game.setFitsSystemWindows(false);
        game.setHorizontalScrollBarEnabled(false);
        game.setVerticalScrollBarEnabled(false);
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // Suppress long presses on the battlefield, but keep "Paste" in the invitation field.
        game.setOnLongClickListener(view ->
                game.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        game.setHapticFeedbackEnabled(false);

        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        lan = new PolarLAN(this);
        game.setWebViewClient(new GameFiles(getAssets()));
        game.addJavascriptInterface(lan, "PolarLAN");

        frame.addView(game, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        // Render 100% edge-to-edge with zero padding on native views.
        // Forward only the physical cutout safe area (in CSS dp) so HUD icons dodge
        // the camera hole while backgrounds and bars fill the entire screen.
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(0, 0, 0, 0);
            if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout dc = insets.getDisplayCutout();
                float density = Math.max(1f, getResources().getDisplayMetrics().density);
                if (dc != null) {
                    cutoutL = dc.getSafeInsetLeft() / density;
                    cutoutT = dc.getSafeInsetTop() / density;
                    cutoutR = dc.getSafeInsetRight() / density;
                    cutoutB = dc.getSafeInsetBottom() / density;
                } else {
                    cutoutL = cutoutT = cutoutR = cutoutB = 0f;
                }
                if (game != null && game.isAttachedToWindow()) {
                    game.evaluateJavascript(cutoutJs(), null);
                }
            }
            if (Build.VERSION.SDK_INT >= 30) {
                return WindowInsets.CONSUMED;
            }
            if (Build.VERSION.SDK_INT >= 28) {
                return insets.consumeDisplayCutout().consumeSystemWindowInsets();
            }
            return insets.consumeSystemWindowInsets();
        });
        setContentView(frame);
        immersive();
        frame.requestApplyInsets();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        game.loadUrl("https://" + HOST + "/index.html");
    }

    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        }
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private void handleBack() {
        game.evaluateJavascript("typeof window.gameBack === 'function' && window.gameBack() !== false",
                result -> {
                    if (!"true".equals(result)) moveTaskToBack(true);
                });
    }

    @Override public void onBackPressed() { handleBack(); }

    private void syncViewport() {
        final WebView target = game;
        if (target == null) return;
        String js = FULLSCREEN_STAGE_JS + cutoutJs();
        target.evaluateJavascript(js, null);
        target.postDelayed(() -> {
            if (game == target && target.isAttachedToWindow()) {
                target.evaluateJavascript(FULLSCREEN_STAGE_JS + cutoutJs(), null);
            }
        }, 250);
    }

    @Override public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        immersive();
        syncViewport();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            immersive();
            syncViewport();
        }
    }

    @Override protected void onPause() {
        game.evaluateJavascript("window.dispatchEvent(new Event('blur'))", null);
        game.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        game.onResume();
        immersive();
    }

    @Override protected void onDestroy() {
        WebView target = game;
        game = null;
        target.removeJavascriptInterface("PolarLAN");
        if (lan != null) lan.destroy();
        ((FrameLayout) target.getParent()).removeView(target);
        target.destroy();
        super.onDestroy();
    }
}
