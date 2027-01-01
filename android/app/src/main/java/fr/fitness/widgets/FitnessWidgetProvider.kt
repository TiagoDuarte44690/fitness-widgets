package fr.fitness.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

class FitnessWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        var remaining = ids.size
        if (remaining == 0) pending.finish()
        ids.forEach { id ->
            update(context, manager, id) {
                if (--remaining == 0) pending.finish()
            }
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle
    ) = update(context, manager, id) {}

    override fun onEnabled(context: Context) {
        val request = PeriodicWorkRequestBuilder<RefreshWorker>(30, TimeUnit.MINUTES).build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork("refresh", ExistingPeriodicWorkPolicy.KEEP, request)
    }

    override fun onDisabled(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork("refresh")
    }

    companion object {
        fun update(context: Context, manager: AppWidgetManager, id: Int, done: () -> Unit) {
            val def = Catalog.load(context, id)
            if (def == null) {
                showText(context, manager, id, "Widget non configuré : retire-le et ajoute-le à nouveau")
                done()
                return
            }
            showText(context, manager, id, "Chargement…")
            val options = manager.getAppWidgetOptions(id)
            val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 158)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 158)
            try {
                WidgetRenderer.render(context, def, width, height) { bitmap ->
                    val views = RemoteViews(context.packageName, R.layout.widget)
                    views.setImageViewBitmap(R.id.image, bitmap)
                    views.setTextViewText(R.id.message, "")
                    manager.updateAppWidget(id, views)
                    done()
                }
            } catch (e: Throwable) {
                showText(context, manager, id, "Erreur : ${e.message}")
                done()
            }
        }

        private fun showText(context: Context, manager: AppWidgetManager, id: Int, text: String) {
            val views = RemoteViews(context.packageName, R.layout.widget)
            views.setTextViewText(R.id.message, text)
            manager.updateAppWidget(id, views)
        }
    }
}
