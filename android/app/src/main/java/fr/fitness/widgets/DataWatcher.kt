package fr.fitness.widgets

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL

// Détecte un nouveau commit de data/Data.xlsx. Une requête conditionnelle (ETag) qui répond 304
// ne compte pas dans la limite de l'API GitHub.
object DataWatcher {
    private const val URL_COMMITS =
        "https://api.github.com/repos/TiagoDuarte44690/fitness-widgets/commits?path=data/Data.xlsx&per_page=1"
    private const val PREFS = "watcher"
    private const val STALE_MS = 6 * 3600_000L

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun markRendered(context: Context) {
        prefs(context).edit().putLong("rendered", System.currentTimeMillis()).apply()
    }

    // À appeler hors du thread principal. Vrai si les widgets doivent être redessinés.
    fun needsRefresh(context: Context): Boolean {
        val p = prefs(context)
        var changed = false
        try {
            val c = URL(URL_COMMITS).openConnection() as HttpURLConnection
            c.connectTimeout = 10_000
            c.readTimeout = 10_000
            c.setRequestProperty("Accept", "application/vnd.github+json")
            p.getString("etag", null)?.let { c.setRequestProperty("If-None-Match", it) }
            val etag = c.getHeaderField("ETag")
            if (c.responseCode == 200 && etag != null && etag != p.getString("etag", null)) {
                p.edit().putString("etag", etag).apply()
                changed = true
            }
            c.disconnect()
        } catch (_: Exception) {
            // Réseau indisponible : on garde l'affichage actuel.
        }
        val stale = System.currentTimeMillis() - p.getLong("rendered", 0) > STALE_MS
        return changed || stale
    }
}
