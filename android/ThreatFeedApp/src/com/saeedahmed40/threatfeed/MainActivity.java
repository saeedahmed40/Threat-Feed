/*
 * Threat Feed — Adaptive Android wrapper for https://saeedahmed40.com/Threat-Feed/
 * Supports phones, foldables, tablets, desktops (Android Desktop / ChromeOS), and Android XR.
 * Author: Saeed Ahmed
 */
package com.saeedahmed40.threatfeed;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.KeyboardShortcutGroup;
import android.view.KeyboardShortcutInfo;
import android.view.Menu;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {

    private static final String HOME_URL = "https://saeedahmed40.com/Threat-Feed/";
    private static final String HOME_HOST = "saeedahmed40.com";
    private static final String SPLASH_URL = "file:///android_asset/splash.html";
    private static final String OFFLINE_URL = "file:///android_asset/splash.html?offline#offline";
    private static final String STATE_TEXT_ZOOM = "tf_text_zoom";

    private static final int BG = 0xFF141414;
    private static final int ACCENT = 0xFF1BCA32;
    private static final int MIN_TEXT_ZOOM = 60;
    private static final int MAX_TEXT_ZOOM = 200;
    private static final int DEFAULT_TEXT_ZOOM = 100;
    private static final int REQUEST_FILE_CHOOSER = 1001;
    private static final String TAG = "ThreatFeed";

    // Captures <a download> clicks on blob:/data: URLs (PDF briefing, ATT&CK layer JSON)
    // and hands the bytes to the app, since WebView cannot save those by itself.
    private static final String DOWNLOAD_HOOK_JS =
        "(function(){if(window.__tfHook)return;window.__tfHook=true;" +
        "function send(a){var href=a.href||'';if(!(href.indexOf('blob:')===0||href.indexOf('data:')===0))return false;" +
        "var name=a.getAttribute('download')||'download';" +
        "fetch(href).then(function(r){return r.blob();}).then(function(b){var fr=new FileReader();" +
        "fr.onloadend=function(){var s=String(fr.result);AndroidBridge.save(s.substring(s.indexOf(',')+1),name,b.type||'application/octet-stream');};" +
        "fr.readAsDataURL(b);}).catch(function(e){AndroidBridge.fail(String(e));});return true;}" +
        "var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.hasAttribute('download')&&send(this))return;return oc.apply(this,arguments);};" +
        "var od=EventTarget.prototype.dispatchEvent;EventTarget.prototype.dispatchEvent=function(e){if(this instanceof HTMLAnchorElement&&e&&e.type==='click'&&this.hasAttribute('download')&&send(this))return true;return od.apply(this,arguments);};" +
        "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;if(a&&send(a)){e.preventDefault();}},true);" +
        "})();";

    private FrameLayout root;
    private WebView webView;
    private WebView splash;
    private ProgressBar progress;

    private boolean mainFailed = false;
    private boolean splashGone = false;
    private boolean drawerOpen = false;
    private int textZoom = DEFAULT_TEXT_ZOOM;
    private long startedAt;
    private String lastUrl = HOME_URL;
    private String siteFixesJs;
    private ValueCallback<Uri[]> filePathCallback;

    private Object backCallback;
    private boolean backRegistered = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        // Only expose WebView DevTools in debuggable builds.
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debuggable);

        startedAt = System.currentTimeMillis();
        if (savedInstanceState != null) {
            textZoom = clampZoom(savedInstanceState.getInt(STATE_TEXT_ZOOM, DEFAULT_TEXT_ZOOM));
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(BG);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(ColorStateList.valueOf(ACCENT));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(0x00000000));
        progress.setVisibility(View.GONE);
        int progressHeight = Math.max(2, (int) (3 * getResources().getDisplayMetrics().density));

        webView = createMainWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(progress, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, progressHeight, Gravity.TOP));

        if (savedInstanceState == null) {
            attachSplash(SPLASH_URL);
        } else {
            splashGone = true;
        }

        setContentView(root);
        setupEdgeToEdge(root);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(HOME_URL);
        }

        webView.requestFocus();
        updateBackCallback();
    }

    private WebView createMainWebView() {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(BG);
        wv.setFocusable(true);
        wv.setFocusableInTouchMode(true);
        wv.setDefaultFocusHighlightEnabled(true);

        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(true);
        s.setTextZoom(textZoom);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSafeBrowsingEnabled(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUserAgentString(s.getUserAgentString() + " ThreatFeedApp/" + appVersionName());

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true);

        wv.addJavascriptInterface(new Bridge(), "AndroidBridge");

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse local = serveBundledWebAsset(request);
                return local != null ? local : super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                String host = uri.getHost();
                if (("http".equals(scheme) || "https".equals(scheme))
                        && host != null && (host.equals(HOME_HOST) || host.endsWith("." + HOME_HOST))) {
                    return false; // keep saeedahmed40.com navigation in-app
                }
                openExternal(uri); // news articles, NVD, MITRE, mailto:, etc.
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                Log.i(TAG, "pageStarted " + url);
                if (url != null) lastUrl = url;
                drawerOpen = false;
                updateBackCallback();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "pageFinished " + url + " failed=" + mainFailed);
                if (url != null) lastUrl = url;
                view.evaluateJavascript(DOWNLOAD_HOOK_JS, null);
                if (url != null && url.contains("/Threat-Feed")) {
                    view.evaluateJavascript(siteFixes(), null);
                }
                if (!mainFailed) hideSplash();
                updateBackCallback();
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                updateBackCallback();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                Log.w(TAG, "error " + error.getErrorCode() + " " + error.getDescription() + " " + request.getUrl());
                if (request.isForMainFrame()) {
                    mainFailed = true;
                    showOffline();
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                Log.e(TAG, "WebView render process gone (didCrash=" + detail.didCrash() + "); recreating");
                recoverWebView();
                return true;
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) {
                progress.setProgress(p);
                progress.setVisibility(splashGone && p < 100 ? View.VISIBLE : View.GONE);
                if (!splashGone && !mainFailed && splash != null) {
                    splash.evaluateJavascript("setProgress(" + p + ")", null);
                }
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, "console: " + m.message());
                return true;
            }

            // Native Android file chooser so <input type="file"> imports .apkg / .txt / .tsv / .csv / .json Anki decks.
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Import Anki Deck"), REQUEST_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, R.string.msg_no_file_picker, Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        wv.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimetype, long contentLength) {
                String safeMime = (mimetype != null && !mimetype.isEmpty()) ? mimetype : "application/octet-stream";
                String name = sanitizeFileName(URLUtil.guessFileName(url, contentDisposition, safeMime));
                if (url.startsWith("blob:") || url.startsWith("data:")) {
                    String js = "fetch(" + JSONObject.quote(url) + ").then(function(r){return r.blob();}).then(function(b){" +
                        "var fr=new FileReader();" +
                        "fr.onloadend=function(){var s=String(fr.result);" +
                        "AndroidBridge.save(s.substring(s.indexOf(',')+1)," + JSONObject.quote(name) + ",b.type||" + JSONObject.quote(safeMime) + ");};" +
                        "fr.readAsDataURL(b);}).catch(function(e){AndroidBridge.fail(String(e));});";
                    if (webView != null) webView.evaluateJavascript(js, null);
                    return;
                }
                try {
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm == null) {
                        openExternal(Uri.parse(url));
                        return;
                    }
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(safeMime);
                    req.addRequestHeader("User-Agent", userAgent);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) req.addRequestHeader("Cookie", cookies);
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                    dm.enqueue(req);
                    Toast.makeText(MainActivity.this, getString(R.string.msg_downloading, name), Toast.LENGTH_SHORT).show();
                } catch (Exception e) {
                    openExternal(Uri.parse(url));
                }
            }
        });

        return wv;
    }

    // Recovers gracefully if the OS terminates the WebView renderer under memory pressure
    // (common on foldables, multi-window desktops, and XR headsets).
    private void recoverWebView() {
        if (isFinishing() || isDestroyed()) return;
        destroyWebView(webView);
        webView = createMainWebView();
        root.addView(webView, 0, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        drawerOpen = false;
        mainFailed = false;
        Toast.makeText(this, R.string.msg_reloading_renderer, Toast.LENGTH_SHORT).show();
        webView.loadUrl(lastUrl != null ? lastUrl : HOME_URL);
        webView.requestFocus();
        updateBackCallback();
    }

    private void attachSplash(String url) {
        if (splash == null) {
            splash = new WebView(this);
            splash.setBackgroundColor(BG);
            splash.setFocusable(true);
            splash.setFocusableInTouchMode(true);
            WebSettings ss = splash.getSettings();
            ss.setJavaScriptEnabled(true);
            ss.setAllowFileAccess(false);
            ss.setAllowContentAccess(false);
            splash.addJavascriptInterface(new Shell(), "AndroidShell");
            root.addView(splash, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        splash.animate().cancel();
        splash.setAlpha(1f);
        splash.setVisibility(View.VISIBLE);
        splash.loadUrl(url);
    }

    private void destroySplash() {
        if (splash != null) {
            splash.animate().cancel();
            destroyWebView(splash);
            splash = null;
        }
    }

    private void destroyWebView(WebView wv) {
        if (wv == null) return;
        ViewGroup parent = (ViewGroup) wv.getParent();
        if (parent != null) parent.removeView(wv);
        wv.stopLoading();
        wv.setWebChromeClient(null);
        wv.setWebViewClient(new WebViewClient());
        wv.destroy();
    }

    // Serves the APK's bundled Threat-Feed shell (index.html, script.js, anki.js, icons) on the
    // real https://saeedahmed40.com/Threat-Feed/ origin so Anki Dojo, Cyber Knowledge Health Bar,
    // and Latest News Health Check work immediately while live RSS feeds & summaries fetch online.
    private WebResourceResponse serveBundledWebAsset(WebResourceRequest request) {
        if (request == null || !"GET".equalsIgnoreCase(request.getMethod())) return null;
        Uri uri = request.getUrl();
        if (uri == null || !HOME_HOST.equalsIgnoreCase(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null) return null;

        String assetPath = null;
        String mime = null;
        String encoding = "UTF-8";

        if (path.equals("/Threat-Feed") || path.equals("/Threat-Feed/") || path.equals("/Threat-Feed/index.html")) {
            assetPath = "web/index.html";
            mime = "text/html";
        } else if (path.equals("/Threat-Feed/anki.js")) {
            assetPath = "web/anki.js";
            mime = "application/javascript";
        } else if (path.equals("/Threat-Feed/script.js")) {
            assetPath = "web/script.js";
            mime = "application/javascript";
        } else if (path.equals("/Threat-Feed/favicon.svg")) {
            assetPath = "web/favicon.svg";
            mime = "image/svg+xml";
        } else if (path.equals("/Threat-Feed/apple-touch-icon.png")) {
            assetPath = "web/apple-touch-icon.png";
            mime = "image/png";
            encoding = null;
        }

        if (assetPath == null) return null;
        try {
            InputStream stream = getAssets().open(assetPath);
            return new WebResourceResponse(mime, encoding, stream);
        } catch (Exception e) {
            return null; // Fall back to live HTTPS network if asset isn't bundled
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_FILE_CHOOSER && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                Uri single = data.getData();
                if (single != null) {
                    results = new Uri[]{ single };
                } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    private String appVersionName() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (pi != null && pi.versionName != null) return pi.versionName;
        } catch (Exception ignored) {
        }
        return "1.6";
    }

    private String siteFixes() {
        if (siteFixesJs == null) {
            try (InputStream in = getAssets().open("site-fixes.js");
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                siteFixesJs = bos.toString("UTF-8");
            } catch (Exception e) {
                Log.w(TAG, "site-fixes.js missing", e);
                siteFixesJs = "";
            }
        }
        return siteFixesJs;
    }

    // Keeps the terminal splash up briefly so the boot log can play, then fades out and frees memory.
    private void hideSplash() {
        if (splashGone || splash == null) {
            splashGone = true;
            return;
        }
        long wait = Math.max(0, 2000 - (System.currentTimeMillis() - startedAt));
        splash.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (mainFailed || splashGone || splash == null || isDestroyed()) return;
                splashGone = true;
                splash.evaluateJavascript("setProgress(100)", null);
                splash.animate().alpha(0f).setDuration(350).withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        destroySplash();
                        if (webView != null) webView.requestFocus();
                    }
                });
            }
        }, wait);
    }

    private void showOffline() {
        splashGone = false;
        progress.setVisibility(View.GONE);
        attachSplash(OFFLINE_URL);
        if (splash != null) splash.requestFocus();
    }

    private void retryConnection() {
        mainFailed = false;
        splashGone = false;
        startedAt = System.currentTimeMillis();
        attachSplash(SPLASH_URL);
        if (webView != null) webView.loadUrl(HOME_URL);
    }

    private class Shell {
        @JavascriptInterface
        public void retry() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    retryConnection();
                }
            });
        }
    }

    // Opens external URLs (news articles, NVD, MITRE) in an adjacent window on large screens,
    // foldables, desktops, and Android XR Home Space so Threat Feed stays visible side-by-side.
    private void openExternal(Uri uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        boolean largeOrMultiWindow =
            isInMultiWindowMode()
            || getResources().getConfiguration().smallestScreenWidthDp >= 600;
        if (largeOrMultiWindow) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT);
        }
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.msg_no_app_for_link, Toast.LENGTH_SHORT).show();
        }
    }

    private static String sanitizeFileName(String raw) {
        if (raw == null) return "threat-feed-export";
        String cleaned = raw.replace('\\', '_').replace('/', '_').replaceAll("[\\x00-\\x1F\\x7F]", "").trim();
        while (cleaned.startsWith(".")) cleaned = cleaned.substring(1);
        return cleaned.isEmpty() ? "threat-feed-export" : cleaned;
    }

    private class Bridge {
        @JavascriptInterface
        public void save(String base64, String fileName, String mime) {
            String safeName = sanitizeFileName(fileName);
            String safeMime = (mime != null && !mime.isEmpty()) ? mime : "application/octet-stream";
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String where;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri item = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (item == null) throw new IllegalStateException("Could not create MediaStore entry");
                    try (OutputStream os = cr.openOutputStream(item)) {
                        if (os == null) throw new IllegalStateException("Could not open output stream");
                        os.write(data);
                    }
                    where = "Downloads";
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) throw new IllegalStateException("Downloads directory unavailable");
                    File f = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(f)) {
                        fos.write(data);
                    }
                    where = f.getAbsolutePath();
                }
                final String msg = getString(R.string.msg_saved, safeName, where);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                fail(e.getMessage() != null ? e.getMessage() : "Write error");
            }
        }

        @JavascriptInterface
        public void fail(final String message) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(MainActivity.this, getString(R.string.msg_download_failed, message), Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void setDrawerOpen(final boolean open) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    drawerOpen = open;
                    updateBackCallback();
                }
            });
        }
    }

    // ---- Edge-to-edge & adaptive windowing ---------------------------------------------

    // Edge-to-edge (mandatory on targetSdk 35/36+): draw behind system bars, then pad the root
    // container by status/navigation bars, display cutouts, desktop caption bars, and IME so
    // nothing is clipped on phones, foldables, tablets, desktop windows, or XR panels.
    private void setupEdgeToEdge(final View container) {
        if (Build.VERSION.SDK_INT < 30) return;
        if (Build.VERSION.SDK_INT < 35) {
            enableEdgeToEdgePre35();
        }
        applyDarkSystemBarsAppearance();

        container.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.captionBar());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            }
        });
        container.requestApplyInsets();
    }

    @SuppressWarnings("deprecation")
    private void enableEdgeToEdgePre35() {
        getWindow().setDecorFitsSystemWindows(false);
    }

    private void applyDarkSystemBarsAppearance() {
        if (Build.VERSION.SDK_INT < 30) return;
        View decor = getWindow().getDecorView();
        decor.post(new Runnable() {
            @Override
            public void run() {
                WindowInsetsController controller = getWindow().getInsetsController();
                if (controller == null) return;
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                if (Build.VERSION.SDK_INT >= 35) {
                    mask |= WindowInsetsController.APPEARANCE_LIGHT_CAPTION_BARS;
                }
                // Clear light-bar bits so icons/caption text stay bright on our #141414 dark surface.
                controller.setSystemBarsAppearance(0, mask);
            }
        });
    }

    // ---- Desktop, tablet, ChromeOS & Android XR input parity ---------------------------

    private int clampZoom(int zoom) {
        return Math.max(MIN_TEXT_ZOOM, Math.min(MAX_TEXT_ZOOM, zoom));
    }

    private void setZoom(int zoom) {
        textZoom = clampZoom(zoom);
        if (webView != null) {
            webView.getSettings().setTextZoom(textZoom);
        }
    }

    private void adjustZoom(int delta) {
        setZoom(textZoom + delta);
    }

    @Override
    public void onProvideKeyboardShortcuts(List<KeyboardShortcutGroup> data, Menu menu, int deviceId) {
        List<KeyboardShortcutInfo> items = new ArrayList<>();
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_reload), KeyEvent.KEYCODE_R, KeyEvent.META_CTRL_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_search), KeyEvent.KEYCODE_F, KeyEvent.META_CTRL_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_anki), KeyEvent.KEYCODE_K, KeyEvent.META_CTRL_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_back), KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.META_ALT_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_forward), KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.META_ALT_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_home), KeyEvent.KEYCODE_MOVE_HOME, KeyEvent.META_ALT_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_zoom_in), KeyEvent.KEYCODE_PLUS, KeyEvent.META_CTRL_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_zoom_out), KeyEvent.KEYCODE_MINUS, KeyEvent.META_CTRL_ON));
        items.add(new KeyboardShortcutInfo(getString(R.string.shortcut_zoom_reset), KeyEvent.KEYCODE_0, KeyEvent.META_CTRL_ON));
        data.add(new KeyboardShortcutGroup(getString(R.string.shortcut_group_navigation), items));
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            int code = event.getKeyCode();
            boolean ctrl = event.isCtrlPressed();
            boolean alt = event.isAltPressed();

            if (code == KeyEvent.KEYCODE_F5 || (ctrl && code == KeyEvent.KEYCODE_R)) {
                if (mainFailed) {
                    retryConnection();
                } else if (webView != null) {
                    webView.reload();
                }
                return true;
            }
            if (ctrl && code == KeyEvent.KEYCODE_F && webView != null) {
                webView.evaluateJavascript("window.__tfFocusSearch && window.__tfFocusSearch()", null);
                return true;
            }
            if (ctrl && code == KeyEvent.KEYCODE_K && webView != null) {
                webView.evaluateJavascript("window.__tfFocusAnki && window.__tfFocusAnki()", null);
                return true;
            }
            if ((alt && code == KeyEvent.KEYCODE_DPAD_LEFT) || code == KeyEvent.KEYCODE_NAVIGATE_PREVIOUS) {
                if (canHandleBack()) {
                    handleBack();
                    return true;
                }
            }
            if ((alt && code == KeyEvent.KEYCODE_DPAD_RIGHT)
                    || code == KeyEvent.KEYCODE_FORWARD
                    || code == KeyEvent.KEYCODE_NAVIGATE_NEXT) {
                if (webView != null && webView.canGoForward()) {
                    webView.goForward();
                    updateBackCallback();
                    return true;
                }
            }
            if (alt && code == KeyEvent.KEYCODE_MOVE_HOME && webView != null) {
                webView.loadUrl(HOME_URL);
                return true;
            }
            if (ctrl && (code == KeyEvent.KEYCODE_PLUS || code == KeyEvent.KEYCODE_EQUALS || code == KeyEvent.KEYCODE_NUMPAD_ADD)) {
                adjustZoom(10);
                return true;
            }
            if (ctrl && (code == KeyEvent.KEYCODE_MINUS || code == KeyEvent.KEYCODE_NUMPAD_SUBTRACT)) {
                adjustZoom(-10);
                return true;
            }
            if (ctrl && (code == KeyEvent.KEYCODE_0 || code == KeyEvent.KEYCODE_NUMPAD_0)) {
                setZoom(DEFAULT_TEXT_ZOOM);
                return true;
            }
            if (code == KeyEvent.KEYCODE_ESCAPE && drawerOpen && webView != null) {
                closeDrawer();
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        // Mouse / trackpad / XR pointer: Ctrl + scroll wheel zooms text cleanly.
        if (event.getActionMasked() == MotionEvent.ACTION_SCROLL
                && (event.getMetaState() & KeyEvent.META_CTRL_ON) != 0
                && event.isFromSource(InputDevice.SOURCE_CLASS_POINTER)) {
            float vScroll = event.getAxisValue(MotionEvent.AXIS_VSCROLL);
            if (vScroll != 0f) {
                adjustZoom(vScroll > 0f ? 10 : -10);
                return true;
            }
        }
        // Mouse back / forward side buttons.
        if (event.getActionMasked() == MotionEvent.ACTION_BUTTON_PRESS) {
            int btn = event.getActionButton();
            if (btn == MotionEvent.BUTTON_BACK && canHandleBack()) {
                handleBack();
                return true;
            }
            if (btn == MotionEvent.BUTTON_FORWARD && webView != null && webView.canGoForward()) {
                webView.goForward();
                updateBackCallback();
                return true;
            }
        }
        return super.dispatchGenericMotionEvent(event);
    }

    // ---- Predictive back (Android 13–16+) & back navigation ----------------------------

    private boolean canHandleBack() {
        return drawerOpen || (webView != null && webView.canGoBack());
    }

    private void closeDrawer() {
        drawerOpen = false;
        if (webView != null) {
            webView.evaluateJavascript("window.__tfCloseDrawer && window.__tfCloseDrawer()", null);
        }
        updateBackCallback();
    }

    private void handleBack() {
        if (drawerOpen) {
            closeDrawer();
        } else if (webView != null && webView.canGoBack()) {
            webView.goBack();
            updateBackCallback();
        }
    }

    // Predictive back (targetSdk 36 disables onBackPressed on Android 16): callback is registered
    // only while the inspector drawer is open or WebView has history, so at the home state the
    // system can run its native predictive back-to-home animation.
    private void updateBackCallback() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (backCallback == null) {
            backCallback = new OnBackInvokedCallback() {
                @Override
                public void onBackInvoked() {
                    handleBack();
                }
            };
        }
        boolean want = canHandleBack();
        OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
        if (want && !backRegistered) {
            d.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, (OnBackInvokedCallback) backCallback);
            backRegistered = true;
        } else if (!want && backRegistered) {
            d.unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
            backRegistered = false;
        }
    }

    // Android 12 and below still deliver the classic back event.
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (canHandleBack()) {
            handleBack();
        } else {
            super.onBackPressed();
        }
    }

    // ---- Configuration, foldables, multi-window & lifecycle ----------------------------

    // Resizes, rotation, split-screen, freeform/desktop windows, folding/unfolding, XR panel
    // resizing, and moving between displays arrive here instead of recreating the activity.
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        Log.i(TAG, "window changed: " + c.screenWidthDp + "x" + c.screenHeightDp + "dp sw" + c.smallestScreenWidthDp
            + " multiWindow=" + isInMultiWindowMode());
        if (root != null) root.requestApplyInsets();
        applyDarkSystemBarsAppearance();
        if (webView != null) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('resize'))", null);
        }
    }

    @Override
    public void onMultiWindowModeChanged(boolean isInMultiWindowMode, Configuration newConfig) {
        super.onMultiWindowModeChanged(isInMultiWindowMode, newConfig);
        if (root != null) root.requestApplyInsets();
        applyDarkSystemBarsAppearance();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putInt(STATE_TEXT_ZOOM, textZoom);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        applyDarkSystemBarsAppearance();
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (Build.VERSION.SDK_INT >= 33 && backRegistered && backCallback != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) backCallback);
            backRegistered = false;
        }
        destroySplash();
        destroyWebView(webView);
        webView = null;
        super.onDestroy();
    }
}
