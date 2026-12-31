package com.spidernet.accounting

import android.content.Context
import android.graphics.Color
import android.os.Build
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.print.PrintJob
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebChromeClient
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import org.json.JSONTokener

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var rootContainer: FrameLayout
    private var printWebView: WebView? = null
    private var activePrintJob: PrintJob? = null
    private var pendingBackupJson: String? = null
    private var pendingImageBase64: String? = null
    private var pendingJsonExport: Boolean = false

    private val createBackupDocument = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        val json = pendingBackupJson
        val isExport = pendingJsonExport
        pendingBackupJson = null
        pendingJsonExport = false
        val callback = if (isExport) "onNativeExportResult" else "onNativeBackupResult"
        if (uri == null || json == null) {
            notifyJs(callback, false, if (isExport) "تم إلغاء تصدير سجل التدقيق" else "تم إلغاء حفظ النسخة الاحتياطية")
            return@registerForActivityResult
        }
        try {
            contentResolver.openOutputStream(uri, "wt")?.bufferedWriter(Charsets.UTF_8)?.use {
                it.write(json)
                it.flush()
            } ?: throw IllegalStateException("تعذر فتح ملف الحفظ")
            notifyJs(callback, true, if (isExport) "تم تصدير سجل التدقيق في المكان الذي اخترته" else "تم حفظ النسخة الاحتياطية بنجاح في المكان الذي اخترته")
        } catch (e: Exception) {
            notifyJs(callback, false, (if (isExport) "تعذر تصدير سجل التدقيق: " else "تعذر حفظ النسخة الاحتياطية: ") + (e.message ?: "خطأ في الملف"))
        }
    }

    private val createImageDocument = registerForActivityResult(
        ActivityResultContracts.CreateDocument("image/png")
    ) { uri: Uri? ->
        val base64 = pendingImageBase64
        pendingImageBase64 = null
        if (uri == null || base64 == null) {
            notifyJs("onNativeImageResult", false, "تم إلغاء حفظ صورة الكشف")
            return@registerForActivityResult
        }
        try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            if (bytes.isEmpty() || bytes.size > MAX_IMAGE_BYTES) {
                throw IllegalArgumentException("حجم الصورة أكبر من الحد المسموح")
            }
            contentResolver.openOutputStream(uri, "wt")?.use { output ->
                output.write(bytes)
                output.flush()
            } ?: throw IllegalStateException("تعذر فتح ملف الصورة")
            notifyJs("onNativeImageResult", true, "تم حفظ صورة الكشف في المكان الذي اخترته")
        } catch (e: Exception) {
            notifyJs("onNativeImageResult", false, "تعذر حفظ صورة الكشف: " + (e.message ?: "خطأ في الملف"))
        }
    }

    private val openBackupDocument = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri == null) {
            notifyJs("onNativeBackupLoadError", "تم إلغاء اختيار ملف الاستعادة")
            return@registerForActivityResult
        }
        try {
            val bytes = contentResolver.openInputStream(uri)?.use { input ->
                val out = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                var total = 0
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    if (total > MAX_BACKUP_BYTES) throw IllegalArgumentException("حجم ملف النسخة أكبر من 20 ميجابايت")
                    out.write(buffer, 0, count)
                }
                out.toByteArray()
            } ?: throw IllegalStateException("تعذر قراءة الملف المختار")
            val json = bytes.toString(Charsets.UTF_8)
            val quotedJson = JSONObject.quote(json)
            val quotedName = JSONObject.quote(uri.lastPathSegment ?: "backup.json")
            webView.post {
                webView.evaluateJavascript(
                    "window.onNativeBackupLoaded && window.onNativeBackupLoaded(" + quotedJson + ", " + quotedName + ")",
                    null
                )
            }
        } catch (e: Exception) {
            notifyJs("onNativeBackupLoadError", "تعذرت قراءة النسخة الاحتياطية: " + (e.message ?: "ملف غير صالح"))
        }
    }

    inner class BackupBridge {
        @JavascriptInterface
        fun setSystemTheme(theme: String) {
            if (theme != "light" && theme != "dark") return
            runOnUiThread { updateSystemBars(theme) }
        }


        @JavascriptInterface
        fun saveBackup(json: String, fileName: String) {
            runOnUiThread {
                pendingJsonExport = false
                if (json.toByteArray(Charsets.UTF_8).size > MAX_BACKUP_BYTES) {
                    notifyJs("onNativeBackupResult", false, "حجم النسخة أكبر من 20 ميجابايت")
                    return@runOnUiThread
                }
                pendingBackupJson = json
                createBackupDocument.launch(fileName.ifBlank { "spider-net-backup.json" })
            }
        }

        @JavascriptInterface
        fun saveJsonExport(json: String, fileName: String) {
            runOnUiThread {
                if (json.toByteArray(Charsets.UTF_8).size > MAX_BACKUP_BYTES) {
                    notifyJs("onNativeExportResult", false, "حجم ملف التصدير أكبر من 20 ميجابايت")
                    return@runOnUiThread
                }
                pendingBackupJson = json
                pendingJsonExport = true
                createBackupDocument.launch(fileName.ifBlank { "spider-net-audit.json" })
            }
        }

        @JavascriptInterface
        fun saveImage(base64Png: String, fileName: String) {
            runOnUiThread {
                if (base64Png.isBlank() || base64Png.length > MAX_IMAGE_BASE64_CHARS) {
                    notifyJs("onNativeImageResult", false, "الصورة فارغة أو أكبر من الحد المسموح")
                    return@runOnUiThread
                }
                pendingImageBase64 = base64Png
                createImageDocument.launch(fileName.ifBlank { "spider-net-statement.png" })
            }
        }

        @JavascriptInterface
        fun printPage(jobName: String) {
            runOnUiThread {
                if (printWebView != null || activePrintJob?.let { !it.isCompleted && !it.isCancelled && !it.isFailed } == true) {
                    notifyJs("onNativePrintResult", false, "هناك مهمة طباعة قيد التنفيذ. أكملها أو ألغها أولاً.")
                    return@runOnUiThread
                }
                try {
                    val label = jobName.trim().ifBlank { "SPIDER NET" }
                    // Capture the print-only DOM state, then print it in a separate WebView.
                    // Android documents that the visible WebView should not be drawn while its
                    // PrintDocumentAdapter is converting the page; a dedicated WebView avoids
                    // changing or freezing the screen the user is currently working on.
                    webView.evaluateJavascript("(function(){return document.documentElement.outerHTML;})()") { encoded ->
                        try {
                            val html = JSONTokener(encoded ?: "null").nextValue() as? String
                                ?: throw IllegalStateException("تعذر تجهيز محتوى المستند للطباعة")
                            webView.evaluateJavascript(
                                "document.body.classList.remove('printing-pos','printing-accounting','printing-bill'); var sheet=document.getElementById('billPrintSheet'); if(sheet) sheet.remove()",
                                null
                            )
                            startIsolatedPrint(label, html)
                        } catch (e: Exception) {
                            notifyJs("onNativePrintResult", false, "تعذر تجهيز المستند للطباعة: " + (e.message ?: "خطأ غير معروف"))
                        }
                    }
                } catch (e: Exception) {
                    notifyJs("onNativePrintResult", false, "تعذر فتح واجهة الطباعة: " + (e.message ?: "خطأ غير معروف"))
                }
            }
        }

        @JavascriptInterface
        fun chooseBackup() {
            runOnUiThread {
                openBackupDocument.launch(arrayOf("application/json", "text/plain", "application/octet-stream"))
            }
        }
    }

    private fun updateSystemBars(theme: String) {
        val isLight = theme == "light"
        window.statusBarColor = Color.parseColor(if (isLight) "#F0F1E8" else "#0C1410")
        window.navigationBarColor = Color.parseColor(if (isLight) "#F0F1E8" else "#0C1410")

        var flags = window.decorView.systemUiVisibility
        flags = if (isLight) {
            flags or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        } else {
            flags and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            flags = if (isLight) {
                flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            } else {
                flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
            }
        }
        window.decorView.systemUiVisibility = flags

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
    }

    private fun startIsolatedPrint(jobName: String, html: String) {
        val capture = WebView(this)
        printWebView = capture
        capture.visibility = View.INVISIBLE
        capture.settings.javaScriptEnabled = false
        capture.settings.domStorageEnabled = false
        capture.settings.allowFileAccess = false
        capture.settings.allowContentAccess = false
        capture.isVerticalScrollBarEnabled = false
        capture.isHorizontalScrollBarEnabled = false

        rootContainer.addView(
            capture,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        capture.webViewClient = object : WebViewClient() {
            private var submitted = false

            override fun onPageFinished(view: WebView, url: String?) {
                if (submitted) return
                submitted = true
                // Allow WebView to complete layout before requesting the print adapter.
                view.postDelayed({
                    try {
                        val manager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                        val adapter = view.createPrintDocumentAdapter(jobName)
                        val job = manager.print(jobName, adapter, PrintAttributes.Builder().build())
                        activePrintJob = job
                        notifyJs(
                            "onNativePrintResult",
                            true,
                            "تم فتح نافذة طباعة Android. اختر الطابعة أو حفظ PDF وأكمل العملية."
                        )
                        monitorPrintJob(job, view)
                    } catch (e: Exception) {
                        notifyJs(
                            "onNativePrintResult",
                            false,
                            "تعذر بدء الطباعة: " + (e.message ?: "خطأ غير معروف")
                        )
                        releasePrintWebView(view)
                    }
                }, 350)
            }
        }

        capture.loadDataWithBaseURL(
            "https://appassets.androidplatform.net/assets/",
            html,
            "text/html",
            "UTF-8",
            null
        )
    }

    private fun monitorPrintJob(job: PrintJob, owner: WebView) {
        val poll = object : Runnable {
            var attempts = 0
            override fun run() {
                attempts += 1
                if (job.isCompleted || job.isCancelled || job.isFailed || attempts >= 600) {
                    releasePrintWebView(owner)
                } else {
                    owner.postDelayed(this, 500)
                }
            }
        }
        owner.postDelayed(poll, 500)
    }

    private fun releasePrintWebView(view: WebView) {
        if (printWebView !== view) return
        activePrintJob = null
        printWebView = null
        (view.parent as? ViewGroup)?.removeView(view)
        view.stopLoading()
        view.destroy()
    }

    private fun notifyJs(callback: String, message: String) {
        if (!::webView.isInitialized) return
        val quotedMessage = JSONObject.quote(message)
        webView.post {
            webView.evaluateJavascript(
                "window." + callback + " && window." + callback + "(" + quotedMessage + ")",
                null
            )
        }
    }

    private fun notifyJs(callback: String, success: Boolean, message: String) {
        if (!::webView.isInitialized) return
        val quotedMessage = JSONObject.quote(message)
        webView.post {
            val script = if (callback == "onNativeBackupResult" || callback == "onNativeImageResult" || callback == "onNativePrintResult" || callback == "onNativeExportResult") {
                "window." + callback + " && window." + callback + "(" + success + ", " + quotedMessage + ")"
            } else {
                "window." + callback + " && window." + callback + "(" + quotedMessage + ")"
            }
            webView.evaluateJavascript(script, null)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        updateSystemBars("dark")
        webView = WebView(this)
        rootContainer = FrameLayout(this)
        rootContainer.addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        setContentView(rootContainer)
        WebView.setWebContentsDebuggingEnabled(false)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.settings.databaseEnabled = true
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(BackupBridge(), "AndroidBackup")

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return request.url.host != "appassets.androidplatform.net"
            }
        }
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "window.onAndroidBackPressed ? window.onAndroidBackPressed() : false"
                ) { handled ->
                    if (handled != "true") {
                        if (webView.canGoBack()) webView.goBack() else finish()
                    }
                }
            }
        })
    }

    override fun onDestroy() {
        printWebView?.let { releasePrintWebView(it) }
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val MAX_BACKUP_BYTES = 20 * 1024 * 1024
        private const val MAX_IMAGE_BYTES = 20 * 1024 * 1024
        private const val MAX_IMAGE_BASE64_CHARS = ((MAX_IMAGE_BYTES + 2) / 3) * 4 + 16
    }
}
