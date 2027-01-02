package fr.fitness.widgets

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.URL
import kotlin.concurrent.thread

// Travail en arrière-plan : vérifie une nouvelle version de l'appli, puis actualise les widgets.
// La progression est un anneau dans la barre d'état (icône de notification à niveaux).
class RefreshService : Service() {
    private val main = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    private fun manager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun progressNotification(percent: Int): Notification =
        NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ring, percent / 10)
            .setContentTitle("Actualisation des widgets")
            .setContentText("$percent %")
            .setOnlyAlertOnce(true).setOngoing(true).setSilent(true)
            .build()

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        manager().createNotificationChannel(NotificationChannel(CHANNEL, "Actualisation", NotificationManager.IMPORTANCE_LOW))
        manager().createNotificationChannel(NotificationChannel(CHANNEL_UPDATE, "Mises à jour", NotificationManager.IMPORTANCE_HIGH))
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(1, progressNotification(0), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else startForeground(1, progressNotification(0))

        // Un seul chargement à la fois : un second clic rejoint celui en cours.
        if (running) return START_NOT_STICKY
        running = true
        val app = applicationContext
        checkUpdate()
        val ids = Refresher.widgetIds(app)
        Refresher.refresh(app, ids, { done, total, _ ->
            manager().notify(1, progressNotification(if (total == 0) 100 else 100 * done / total))
        }) { errors ->
            if (errors > 0) {
                manager().notify(3, NotificationCompat.Builder(this, CHANNEL_UPDATE)
                    .setSmallIcon(R.drawable.ring, 10)
                    .setContentTitle("$errors widget(s) en échec").setAutoCancel(true).build())
            }
            running = false
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
        return START_NOT_STICKY
    }

    // Compare le numéro de build de la Release « apk-latest » à la version installée.
    private fun checkUpdate() = thread {
        try {
            val json = JSONObject(URL("https://api.github.com/repos/TiagoDuarte44690/fitness-widgets/releases/tags/apk-latest").readText())
            val latest = json.optString("name").filter { it.isDigit() }.toIntOrNull() ?: return@thread
            val current = packageManager.getPackageInfo(packageName, 0).longVersionCode
            if (latest <= current) return@thread
            val assets = json.getJSONArray("assets")
            var url: String? = null
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                if (a.getString("name").endsWith(".apk")) url = a.getString("browser_download_url")
            }
            url ?: return@thread
            val dir = File(cacheDir, "updates").apply { mkdirs() }
            val file = File(dir, "app.apk")
            URL(url).openStream().use { input -> file.outputStream().use { input.copyTo(it) } }
            main.post { notifyInstall(file) }
        } catch (_: Throwable) {
        }
    }

    private fun notifyInstall(file: File) {
        val uri = FileProvider.getUriForFile(this, "fr.fitness.widgets.files", file)
        val install = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        val pending = PendingIntent.getActivity(this, 0, install, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        manager().notify(2, NotificationCompat.Builder(this, CHANNEL_UPDATE)
            .setSmallIcon(R.drawable.ring, 10)
            .setContentTitle("Nouvelle version prête")
            .setContentText("Touche pour installer")
            .setContentIntent(pending).setAutoCancel(true).build())
    }

    companion object {
        @Volatile private var running = false
        const val CHANNEL = "refresh"
        const val CHANNEL_UPDATE = "update"
    }
}
