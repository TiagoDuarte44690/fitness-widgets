package fr.fitness.widgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import androidx.work.Worker
import androidx.work.WorkerParameters

// Le rendu exige le thread principal : le worker vérifie si Data.xlsx a changé et déclenche la mise à jour.
class RefreshWorker(private val context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        if (!DataWatcher.needsRefresh(context)) return Result.success()
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, FitnessWidgetProvider::class.java))
        val intent = Intent(context, FitnessWidgetProvider::class.java)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        context.sendBroadcast(intent)
        return Result.success()
    }
}
