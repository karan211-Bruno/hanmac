#!/usr/bin/env python3
"""
Tooword v0.4.0 — Android Tablet & Mobile APK Builder
Generates the native Android project in android/ and builds a signed, zipaligned
universal APK (release/Tooword-0.4.0-Android-Tablet.apk) using Android SDK build-tools.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ANDROID_DIR = ROOT / "android"
WEB_SRC_DIR = ROOT / "out" / "renderer"
ICON_SRC = ROOT / "resources" / "icon.png"
RELEASE_DIR = ROOT / "release"

SDK_ROOT = Path.home() / "Library" / "Android" / "sdk"
BUILD_TOOLS = SDK_ROOT / "build-tools" / "35.0.0"
PLATFORM_JAR = SDK_ROOT / "platforms" / "android-34" / "android.jar"
JBR_HOME = Path("/Applications/Android Studio.app/Contents/jbr/Contents/Home")

VERSION_NAME = "0.4.2"
VERSION_CODE = "7"
APK_NAME = f"Tooword-{VERSION_NAME}-Android-Tablet.apk"


def write_android_sources() -> None:
    src_pkg = ANDROID_DIR / "src" / "com" / "hanmac" / "word"
    res_dir = ANDROID_DIR / "res"
    assets_www = ANDROID_DIR / "assets" / "www"

    src_pkg.mkdir(parents=True, exist_ok=True)
    (res_dir / "values").mkdir(parents=True, exist_ok=True)
    assets_www.mkdir(parents=True, exist_ok=True)

    # 1. Bundle self-contained index.html into assets/www/index.html
    assets_src = WEB_SRC_DIR / "assets"
    css_files = sorted(assets_src.glob("*.css"))
    js_files = sorted(assets_src.glob("*.js"))
    css_text = "\n".join(f.read_text(encoding="utf-8") for f in css_files)
    js_text = "\n".join(f.read_text(encoding="utf-8") for f in js_files)
    safe_js = js_text.replace("</script", "<\\/script")

    inline_html = (
        '<!doctype html><html lang="ko"><head><meta charset="UTF-8" />'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />'
        "<title>Tooword</title><style>"
        + css_text
        + '</style></head><body><div id="root"></div><script type="module">'
        + safe_js
        + "</script></body></html>"
    )
    (assets_www / "index.html").write_text(inline_html, encoding="utf-8")

    # 2. Generate launcher icons across tablet & phone densities
    densities = [
        ("mipmap-mdpi", 48),
        ("mipmap-hdpi", 72),
        ("mipmap-xhdpi", 96),
        ("mipmap-xxhdpi", 144),
        ("mipmap-xxxhdpi", 192),
    ]
    for folder, px in densities:
        d = res_dir / folder
        d.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["sips", "-z", str(px), str(px), str(ICON_SRC), "--out", str(d / "ic_launcher.png")],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    # 3. res/values/strings.xml
    (res_dir / "values" / "strings.xml").write_text(
        """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Tooword</string>
</resources>
""",
        encoding="utf-8",
    )

    # 4. AndroidManifest.xml (optimized for Android Tablets, DeX, Multi-Window, and document intents)
    (ANDROID_DIR / "AndroidManifest.xml").write_text(
        f"""<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.hanmac.word"
    android:versionCode="{VERSION_CODE}"
    android:versionName="{VERSION_NAME}"
    android:installLocation="auto">

    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <supports-screens
        android:smallScreens="true"
        android:normalScreens="true"
        android:largeScreens="true"
        android:xlargeScreens="true"
        android:anyDensity="true" />

    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.hardware.faketouch" android:required="false" />

    <application
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:hardwareAccelerated="true"
        android:largeHeap="true"
        android:usesCleartextTraffic="true"
        android:resizeableActivity="true"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.DeviceDefault.Light.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize"
            android:configChanges="orientation|screenSize|screenLayout|keyboard|keyboardHidden|smallestScreenSize|uiMode|density">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>

            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:mimeType="application/x-hwp" />
                <data android:mimeType="application/haansofthwp" />
                <data android:mimeType="application/vnd.hancom.hwp" />
                <data android:mimeType="application/vnd.hancom.hwpx" />
                <data android:mimeType="application/hwp+zip" />
                <data android:mimeType="application/msword" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
                <data android:mimeType="application/x-mspublisher" />
                <data android:mimeType="application/rtf" />
                <data android:mimeType="text/plain" />
                <data android:mimeType="text/html" />
                <data android:mimeType="text/markdown" />
            </intent-filter>
        </activity>
    </application>
</manifest>
""",
        encoding="utf-8",
    )

    # 5. MainActivity.java
    (src_pkg / "MainActivity.java").write_text(
        """package com.hanmac.word;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final int REQ_OPEN_FILE = 1001;
    private static final int REQ_SAVE_FILE = 1002;

    private WebView webView;
    private WebView printWebView;
    private ValueCallback<Uri[]> filePathCallback;
    private byte[] pendingSaveBytes;
    private boolean pageLoaded = false;
    private Uri pendingOpenUri = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.setStatusBarColor(Color.parseColor("#ECE9E1"));
            window.setNavigationBarColor(Color.parseColor("#F2EEE5"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#ECE9E1"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#ECE9E1"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        webView.addJavascriptInterface(new HanMacJsBridge(), "AndroidHanMac");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
                if (pendingOpenUri != null) {
                    Uri toOpen = pendingOpenUri;
                    pendingOpenUri = null;
                    openExternalUri(toOpen);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "문서 열기"), REQ_OPEN_FILE);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        handleIncomingIntent(getIntent());
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action) || Intent.ACTION_EDIT.equals(action)) {
            Uri data = intent.getData();
            if (data != null) {
                if (pageLoaded) {
                    openExternalUri(data);
                } else {
                    pendingOpenUri = data;
                }
            }
        }
    }

    private void openExternalUri(final Uri uri) {
        new Thread(() -> {
            try {
                ContentResolver resolver = getContentResolver();
                String displayName = queryDisplayName(resolver, uri);
                InputStream is = resolver.openInputStream(uri);
                if (is == null) return;
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[16384];
                int n;
                while ((n = is.read(chunk)) != -1) {
                    buffer.write(chunk, 0, n);
                }
                is.close();
                final String base64 = Base64.encodeToString(buffer.toByteArray(), Base64.NO_WRAP);
                final String safeName = displayName
                        .replace("\\\\", "\\\\\\\\")
                        .replace("'", "\\\\'");
                runOnUiThread(() -> {
                    String js = "window.__hanmacNativeOpenBase64 && window.__hanmacNativeOpenBase64('"
                            + base64 + "', '" + safeName + "');";
                    webView.evaluateJavascript(js, null);
                });
            } catch (final Exception e) {
                runOnUiThread(() -> Toast.makeText(
                        MainActivity.this,
                        "문서를 열지 못했습니다: " + e.getMessage(),
                        Toast.LENGTH_LONG
                ).show());
            }
        }).start();
    }

    private String queryDisplayName(ContentResolver resolver, Uri uri) {
        String result = null;
        if ("content".equalsIgnoreCase(uri.getScheme())) {
            try (Cursor cursor = resolver.query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) result = cursor.getString(idx);
                }
            } catch (Exception ignored) {
            }
        }
        if (result == null) {
            result = uri.getLastPathSegment();
        }
        return (result != null && !result.trim().isEmpty()) ? result : "문서.hwpx";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_OPEN_FILE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }

        if (requestCode == REQ_SAVE_FILE) {
            byte[] bytes = pendingSaveBytes;
            pendingSaveBytes = null;
            if (resultCode == Activity.RESULT_OK && data != null && data.getData() != null && bytes != null) {
                Uri targetUri = data.getData();
                try (OutputStream os = getContentResolver().openOutputStream(targetUri)) {
                    if (os != null) {
                        os.write(bytes);
                        os.flush();
                        Toast.makeText(this, "문서를 저장했습니다.", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, "저장 실패: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    public final class HanMacJsBridge {
        @JavascriptInterface
        public void saveFile(final String filename, final String mimeType, final String base64) {
            runOnUiThread(() -> {
                try {
                    pendingSaveBytes = Base64.decode(base64, Base64.DEFAULT);
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType((mimeType != null && !mimeType.isEmpty()) ? mimeType.split(";")[0] : "application/octet-stream");
                    intent.putExtra(Intent.EXTRA_TITLE, (filename != null && !filename.isEmpty()) ? filename : "제목 없음.hwpx");
                    startActivityForResult(Intent.createChooser(intent, "문서 저장"), REQ_SAVE_FILE);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "저장 준비 실패: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void exportPdf(final String title, final String bodyHtml) {
            runOnUiThread(() -> {
                try {
                    printWebView = new WebView(MainActivity.this);
                    String docHtml = "<!doctype html><html lang='ko'><head><meta charset='utf-8'>"
                            + "<style>"
                            + "@page { size: A4; margin: 20mm; }"
                            + "body { font-family: sans-serif; font-size: 11pt; line-height: 1.78; color: #1f1d1a; margin: 0; }"
                            + "table { border-collapse: collapse; width: 100%; margin: 1em 0; }"
                            + "td, th { border: 1px solid #8d877c; padding: 6px 8px; }"
                            + "blockquote { border-left: 3px solid #a8432f; margin: 1em 0; padding-left: 1em; color: #4b463e; }"
                            + ".hanmac-ruby { position: relative; display: inline-block; line-height: 1.25; margin-top: .72em; vertical-align: baseline; }"
                            + ".hanmac-ruby::before { content: attr(data-ruby); position: absolute; bottom: 96%; left: 50%; transform: translateX(-50%); font-size: .56em; line-height: 1.05; white-space: nowrap; color: #5b5347; }"
                            + "</style></head><body>" + (bodyHtml != null ? bodyHtml : "") + "</body></html>";

                    printWebView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                            if (printManager == null) return;
                            String jobName = (title != null && !title.isEmpty()) ? title : "Tooword 문서";
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(jobName);
                            PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                    .build();
                            printManager.print(jobName, adapter, attrs);
                        }
                    });
                    printWebView.loadDataWithBaseURL(null, docHtml, "text/html", "UTF-8", null);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "PDF 인쇄 오류: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void setKeepScreenOn(final boolean enabled) {
            runOnUiThread(() -> {
                Window window = getWindow();
                if (window == null) return;
                if (enabled) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void setFullScreen(final boolean enabled) {
            runOnUiThread(() -> {
                Window window = getWindow();
                if (window == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = window.getInsetsController();
                    if (controller != null) {
                        if (enabled) {
                            controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                            controller.setSystemBarsBehavior(
                                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                            );
                        } else {
                            controller.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                        }
                    }
                } else {
                    View decor = window.getDecorView();
                    if (enabled) {
                        decor.setSystemUiVisibility(
                                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        );
                    } else {
                        decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                    }
                }
            });
        }
        @JavascriptInterface
        public void shareToAi(final String promptText) {
            runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) {
                        cm.setPrimaryClip(ClipData.newPlainText("Tooword AI", promptText != null ? promptText : ""));
                    }
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, promptText != null ? promptText : "");
                    startActivity(Intent.createChooser(sendIntent, "설치된 AI 앱으로 보내기 (Gemini · ChatGPT · Claude 등)"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "AI 앱 공유 오류: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
    }
}
""",
        encoding="utf-8",
    )


def build_apk() -> Path:
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    out_apk = RELEASE_DIR / APK_NAME

    aapt2 = BUILD_TOOLS / "aapt2"
    d8 = BUILD_TOOLS / "d8"
    zipalign = BUILD_TOOLS / "zipalign"
    apksigner = BUILD_TOOLS / "apksigner"
    javac = JBR_HOME / "bin" / "javac"
    keytool = JBR_HOME / "bin" / "keytool"

    env = os.environ.copy()
    env["JAVA_HOME"] = str(JBR_HOME)
    env["PATH"] = f"{JBR_HOME / 'bin'}:{BUILD_TOOLS}:{env.get('PATH', '')}"

    with tempfile.TemporaryDirectory(prefix="hanmac-android-build-") as tmp:
        tmp_path = Path(tmp)
        compiled_res = tmp_path / "compiled_res.zip"
        gen_java = tmp_path / "gen"
        classes_dir = tmp_path / "classes"
        dex_dir = tmp_path / "dex"
        unaligned_apk = tmp_path / "unaligned.apk"
        aligned_apk = tmp_path / "aligned.apk"

        gen_java.mkdir()
        classes_dir.mkdir()
        dex_dir.mkdir()

        # 1. Compile resources with aapt2
        subprocess.run(
            [
                str(aapt2),
                "compile",
                "--dir",
                str(ANDROID_DIR / "res"),
                "-o",
                str(compiled_res),
            ],
            check=True,
            env=env,
        )

        # 2. Link resources + assets + AndroidManifest.xml with aapt2
        subprocess.run(
            [
                str(aapt2),
                "link",
                "-I",
                str(PLATFORM_JAR),
                "--manifest",
                str(ANDROID_DIR / "AndroidManifest.xml"),
                "-A",
                str(ANDROID_DIR / "assets"),
                "-R",
                str(compiled_res),
                "--java",
                str(gen_java),
                "--auto-add-overlay",
                "-0",
                "html",
                "-o",
                str(unaligned_apk),
            ],
            check=True,
            env=env,
        )

        # 3. Compile Java sources (MainActivity.java + generated R.java)
        java_files = list((ANDROID_DIR / "src").rglob("*.java")) + list(gen_java.rglob("*.java"))
        subprocess.run(
            [
                str(javac),
                "--release",
                "11",
                "-encoding",
                "UTF-8",
                "-cp",
                str(PLATFORM_JAR),
                "-d",
                str(classes_dir),
                *[str(f) for f in java_files],
            ],
            check=True,
            env=env,
        )

        # 4. Convert .class files to classes.dex using d8
        class_files = list(classes_dir.rglob("*.class"))
        subprocess.run(
            [
                str(d8),
                "--min-api",
                "26",
                "--lib",
                str(PLATFORM_JAR),
                "--output",
                str(dex_dir),
                *[str(f) for f in class_files],
            ],
            check=True,
            env=env,
        )

        # 5. Add classes.dex into unaligned.apk
        with zipfile.ZipFile(unaligned_apk, "a", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(dex_dir / "classes.dex", "classes.dex")

        # 6. Zipalign APK
        subprocess.run(
            [str(zipalign), "-f", "-p", "4", str(unaligned_apk), str(aligned_apk)],
            check=True,
            env=env,
        )

        # 7. Create signing keystore if needed and sign APK (v1 + v2 + v3)
        keystore = ANDROID_DIR / "hanmac-release.jks"
        if not keystore.exists():
            subprocess.run(
                [
                    str(keytool),
                    "-genkeypair",
                    "-v",
                    "-keystore",
                    str(keystore),
                    "-alias",
                    "hanmac",
                    "-keyalg",
                    "RSA",
                    "-keysize",
                    "2048",
                    "-validity",
                    "10000",
                    "-storepass",
                    "hanmac2026",
                    "-keypass",
                    "hanmac2026",
                    "-dname",
                    "CN=HanMac Word, OU=Office, O=HanMac, L=Seoul, ST=Seoul, C=KR",
                ],
                check=True,
                env=env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

        subprocess.run(
            [
                str(apksigner),
                "sign",
                "--ks",
                str(keystore),
                "--ks-key-alias",
                "hanmac",
                "--ks-pass",
                "pass:hanmac2026",
                "--key-pass",
                "pass:hanmac2026",
                "--out",
                str(out_apk),
                str(aligned_apk),
            ],
            check=True,
            env=env,
        )

        subprocess.run(
            [str(apksigner), "verify", "--verbose", str(out_apk)],
            check=True,
            env=env,
            stdout=subprocess.DEVNULL,
        )

    return out_apk


if __name__ == "__main__":
    write_android_sources()
    apk_path = build_apk()
    size_mb = apk_path.stat().st_size / (1024 * 1024)
    print(f"✓ Built signed Android Tablet APK: {apk_path} ({size_mb:.2f} MB)")
