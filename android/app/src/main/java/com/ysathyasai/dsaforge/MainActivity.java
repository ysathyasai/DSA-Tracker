package com.ysathyasai.dsaforge;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.FrameLayout;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Only packaged assets run inside the WebView. No Internet or storage permission. */
public final class MainActivity extends Activity {
    private static final int OPEN = 1, SAVE = 2;
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            + "font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'";
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private String export;
    private boolean writing;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 13, 14));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);
        settings.setGeolocationEnabled(false);
        web.setWebViewClient(new LocalPages());
        web.setWebChromeClient(new Documents());
        web.addJavascriptInterface(new Exporter(), "ForgeAndroid");
        FrameLayout frame = new FrameLayout(this);
        frame.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets pad = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::navigateBack);
        }
        String route = state == null ? "" : state.getString("route", "");
        web.loadUrl(HOME + (route.matches("#[a-z]+") ? route : ""));
    }

    private static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getEncodedAuthority());
    }

    private final class LocalPages extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!request.isForMainFrame()) return true;
            if (local(uri)) return !"/".equals(uri.getEncodedPath());
            if (request.hasGesture() && uri.getHost() != null &&
                    ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException | SecurityException ex) {
                    message("No browser available");
                }
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getEncodedPath();
            if (local(uri) && "GET".equals(request.getMethod()) && path != null
                    && path.matches("/(assets/)?[a-zA-Z0-9._-]*") && !path.contains("..")) {
                if (path.equals("/")) path = "/index.html";
                try {
                    InputStream data = getAssets().open("www" + path);
                    return new WebResourceResponse(mime(path), "UTF-8", 200, "OK",
                            Collections.singletonMap("Content-Security-Policy", CSP), data);
                } catch (IOException missing) {
                    // Never fall back to fetching a missing asset over the network.
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, null);
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (detail.didCrash()) {
                message("WebView stopped. Update Android System WebView and reopen DSA Forge.");
                finish();
            } else {
                recreate();
            }
            return true;
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }

    private boolean pick(Intent intent, int request) {
        try {
            startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE), request);
            return true;
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            message("File picker unavailable");
            return false;
        }
    }

    private final class Documents extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                   FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = callback;
            // Some file providers classify CSV and JSON as plain text or binary.
            if (!pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), OPEN)) finishOpen(null);
            return true;
        }
    }

    private void finishOpen(Uri uri) {
        if (chooser != null) chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
        chooser = null;
    }

    private final class Exporter {
        @JavascriptInterface public void save(String content, String extension) {
            if (content == null || extension == null) return;
            String type;
            switch (extension) {
                case "json": type = "application/json"; break;
                case "csv": type = "text/csv"; break;
                case "txt": type = "text/plain"; break;
                case "ics": type = "text/calendar"; break;
                default: return;
            }
            runOnUiThread(() -> {
                if (export != null || writing || isDestroyed()) return;
                export = content;
                String name = "dsa-forge-" + System.currentTimeMillis() + "." + extension;
                if (!pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(type)
                        .putExtra(Intent.EXTRA_TITLE, name), SAVE)) finishSave(false);
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        Uri uri = result == RESULT_OK && intent != null ? intent.getData() : null;
        boolean valid = uri != null && "content".equals(uri.getScheme());
        if (request == OPEN) finishOpen(valid ? uri : null);
        if (request != SAVE || export == null) return;
        if (!valid) {
            finishSave(false);
            return;
        }
        final String content = export;
        writing = true;
        new Thread(() -> {
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException();
                out.write(content.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException error) {
                runOnUiThread(() -> finishSave(false));
                return;
            }
            runOnUiThread(() -> finishSave(true));
        }, "forge-export").start();
    }

    private void finishSave(boolean success) {
        export = null;
        writing = false;
        if (isDestroyed()) return;
        message(success ? "File saved" : "File not saved. No records changed.");
        web.evaluateJavascript("window.forgeSaved?.(" + success + ")", null);
    }

    @Override public void onBackPressed() {
        navigateBack();
    }

    private void navigateBack() {
        web.evaluateJavascript("window.forgeBack?.()", handled -> {
            if (isDestroyed() || "true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
            else finish();
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        String url = web.getUrl();
        if (url != null && url.startsWith(HOME)) state.putString("route", url.substring(HOME.length()));
    }

    @Override protected void onDestroy() {
        finishOpen(null);
        web.removeJavascriptInterface("ForgeAndroid");
        ((android.view.ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
