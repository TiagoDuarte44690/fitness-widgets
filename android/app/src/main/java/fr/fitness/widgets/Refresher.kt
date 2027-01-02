package fr.fitness.widgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.widget.RemoteViews
import java.io.File

// Rendu des widgets (un à la fois) et cache des images. Aucun rafraîchissement automatique :
// les widgets affichent l'image en cache, mise à jour uniquement depuis l'application.
object Refresher {
    private const val RAW = "https://raw.githubusercontent.com/TiagoDuarte44690/fitness-widgets/main/"

    fun widgetIds(context: Context): List<Int> {
        val manager = AppWidgetManager.getInstance(context)
        return manager.getAppWidgetIds(ComponentName(context, FitnessWidgetProvider::class.java)).toList()
    }

    private fun cacheFile(context: Context, id: Int) = File(context.filesDir, "widget_$id.png")

    // Affiche l'image en cache (instantané) ou un message si le widget n'a jamais été rendu.
    fun showCached(context: Context, manager: AppWidgetManager, id: Int) {
        val views = RemoteViews(context.packageName, R.layout.widget)
        val file = cacheFile(context, id)
        val bitmap = if (file.exists()) BitmapFactory.decodeFile(file.path) else null
        if (bitmap != null) {
            views.setImageViewBitmap(R.id.image, bitmap)
            views.setTextViewText(R.id.message, "")
        } else {
            views.setTextViewText(R.id.message, "Ouvre l'appli Fitness Widgets pour actualiser")
        }
        manager.updateAppWidget(id, views)
    }

    // Barre de chargement en bas de chaque widget (null = masquée).
    fun showProgress(context: Context, ids: List<Int>, percent: Int?) {
        val manager = AppWidgetManager.getInstance(context)
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.widget)
            views.setViewVisibility(R.id.progress, if (percent == null) android.view.View.GONE else android.view.View.VISIBLE)
            if (percent != null) views.setProgressBar(R.id.progress, 100, percent, false)
            manager.partiallyUpdateAppWidget(id, views)
        }
    }

    // Thread principal obligatoire. progress(fait, total, erreur éventuelle), puis done(nombre d'erreurs).
    fun refresh(
        context: Context, ids: List<Int>,
        progress: (Int, Int, String?) -> Unit, done: (Int) -> Unit
    ) {
        val app = context.applicationContext
        val manager = AppWidgetManager.getInstance(app)
        val dataUrl = RAW + "data/Data.xlsx?t=" + System.currentTimeMillis()
        var errors = 0
        fun next(index: Int) {
            if (index >= ids.size) {
                done(errors)
                return
            }
            val id = ids[index]
            val def = Catalog.load(app, id)
            if (def == null) {
                next(index + 1)
                return
            }
            val options = manager.getAppWidgetOptions(id)
            val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 158)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 158)
            try {
                WidgetRenderer.render(app, def, width, height, dataUrl) { bitmap, ok ->
                    var message: String? = null
                    if (ok) {
                        cacheFile(app, id).outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
                        showCached(app, manager, id)
                    } else {
                        errors++
                        message = "${def.label} : échec"
                    }
                    progress(index + 1, ids.size, message)
                    next(index + 1)
                }
            } catch (e: Throwable) {
                errors++
                progress(index + 1, ids.size, "${def.label} : ${e.message}")
                next(index + 1)
            }
        }
        progress(0, ids.size, null)
        next(0)
    }
}
