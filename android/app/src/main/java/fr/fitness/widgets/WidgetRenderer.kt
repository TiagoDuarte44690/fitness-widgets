package fr.fitness.widgets

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

// Exécute render.html (shim Scriptable + script du dépôt) dans un WebView hors écran.
// La page exporte elle-même son rendu en PNG ; en cas d'échec, un bitmap d'erreur est renvoyé.
// À appeler depuis le thread principal.
object WidgetRenderer {
    private val base = mapOf("small" to (158f to 158f), "medium" to (338f to 158f), "large" to (338f to 354f))
    private const val TIMEOUT_MS = 25_000L

    @SuppressLint("SetJavaScriptEnabled")
    fun render(context: Context, def: WidgetDef, widthDp: Int, heightDp: Int, dataUrl: String, done: (Bitmap, Boolean) -> Unit) {
        // Format choisi d'après la forme réelle du widget ; la mise en page remplit toute la surface.
        val ratio = widthDp.toFloat() / heightDp
        val family = when {
            ratio > 1.6f -> "medium"
            heightDp > 250 -> "large"
            else -> "small"
        }
        val (baseW, baseH) = base.getValue(family)
        val scale = minOf(widthDp / baseW, heightDp / baseH)
        val density = context.resources.displayMetrics.density
        val pxW = (widthDp * density).toInt().coerceAtLeast(1)
        val pxH = (heightDp * density).toInt().coerceAtLeast(1)

        val handler = Handler(Looper.getMainLooper())
        val web = WebView(context.applicationContext)
        var finished = false
        var stage = "démarrage"

        fun finish(bitmap: Bitmap, ok: Boolean) {
            if (finished) return
            finished = true
            web.destroy()
            done(bitmap, ok)
        }

        fun errorBitmap(message: String): Bitmap {
            val bitmap = Bitmap.createBitmap(pxW, pxH, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.parseColor("#0B0813"))
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                textSize = 12f * density
            }
            message.take(120).chunked(28).take(6).forEachIndexed { i, line ->
                canvas.drawText(line, 8f * density, (20f + 16f * i) * density, paint)
            }
            return bitmap
        }

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccessFromFileURLs = true
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        web.addJavascriptInterface(object {
            @JavascriptInterface
            fun onImage(dataUrl: String) {
                val bytes = Base64.decode(dataUrl.substringAfter(","), Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                handler.post { if (bitmap != null) finish(bitmap, true) else finish(errorBitmap("PNG illisible"), false) }
            }

            @JavascriptInterface
            fun onStatus(name: String) {
                stage = name
            }

            @JavascriptInterface
            fun onError(message: String) {
                handler.post { finish(errorBitmap(message), false) }
            }
        }, "AndroidBridge")
        web.webViewClient = object : WebViewClient() {
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) handler.post { finish(errorBitmap("Page : ${error.description}"), false) }
            }
        }

        handler.postDelayed({ finish(errorBitmap("Délai dépassé : $stage"), false) }, TIMEOUT_MS)

        val query = "script=${def.script}&family=$family&scale=$scale&ratio=$density" +
            "&w=${widthDp / scale}&h=${heightDp / scale}&data=${java.net.URLEncoder.encode(dataUrl, "UTF-8")}"
        web.loadUrl("file:///android_asset/render.html?$query")
    }
}
