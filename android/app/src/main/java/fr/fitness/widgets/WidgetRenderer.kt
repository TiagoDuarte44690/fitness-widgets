package fr.fitness.widgets

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

// Exécute render.html (shim Scriptable + script du dépôt) dans un WebView hors écran
// et renvoie le résultat sous forme de bitmap. À appeler depuis le thread principal.
object WidgetRenderer {
    private val base = mapOf("small" to (158f to 158f), "medium" to (338f to 158f), "large" to (338f to 354f))
    private const val TIMEOUT_MS = 40_000L
    private const val POLL_MS = 250L

    @SuppressLint("SetJavaScriptEnabled")
    fun render(context: Context, def: WidgetDef, widthDp: Int, heightDp: Int, done: (Bitmap?) -> Unit) {
        val (baseW, baseH) = base.getValue(def.family)
        val scale = minOf(widthDp / baseW, heightDp / baseH)
        val cssW = baseW * scale
        val cssH = baseH * scale
        val density = context.resources.displayMetrics.density
        val pxW = (cssW * density).toInt().coerceAtLeast(1)
        val pxH = (cssH * density).toInt().coerceAtLeast(1)

        val web = WebView(context.applicationContext)
        web.setLayerType(View.LAYER_TYPE_SOFTWARE, null)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccessFromFileURLs = true
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        web.layout(0, 0, pxW, pxH)

        val handler = Handler(Looper.getMainLooper())
        val started = System.currentTimeMillis()
        var finished = false

        fun finish(bitmap: Bitmap?) {
            if (finished) return
            finished = true
            web.destroy()
            done(bitmap)
        }

        fun poll() {
            if (finished) return
            val title = web.title.orEmpty()
            when {
                title == "ready" || title == "error" -> {
                    val bitmap = Bitmap.createBitmap(pxW, pxH, Bitmap.Config.ARGB_8888)
                    web.draw(Canvas(bitmap))
                    finish(bitmap)
                }
                System.currentTimeMillis() - started > TIMEOUT_MS -> finish(null)
                else -> handler.postDelayed({ poll() }, POLL_MS)
            }
        }

        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) = poll()
        }
        val query = "script=${def.script}&family=${def.family}&scale=$scale"
        web.loadUrl("file:///android_asset/web/render.html?$query")
    }
}
