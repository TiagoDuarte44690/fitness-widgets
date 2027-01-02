package fr.fitness.widgets

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView

// Ouvrir l'appli actualise tous les widgets (anneau de progression), puis la referme.
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val density = resources.displayMetrics.density
        val ring = ProgressRingView(this)
        val status = TextView(this).apply {
            setTextColor(Color.parseColor("#A9A3C2")); gravity = Gravity.CENTER; textSize = 16f
            setPadding(0, (24 * density).toInt(), 0, 0)
        }
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#0B0813"))
            addView(ring, LinearLayout.LayoutParams((220 * density).toInt(), (220 * density).toInt()))
            addView(status)
        }
        setContentView(layout)

        val ids = Refresher.widgetIds(this)
        if (ids.isEmpty()) {
            ring.text = "–"
            status.text = "Aucun widget sur l'écran d'accueil"
            return
        }
        val failures = StringBuilder()
        status.text = "Actualisation…"
        Refresher.refresh(this, ids, { done, total, error ->
            if (error != null) failures.append("\n").append(error)
            ring.text = (100 * done / total).toString() + " %"
            ring.animateTo(done.toFloat() / total)
            status.text = "Actualisation $done/$total$failures"
        }) { errors ->
            ring.animateTo(1f)
            if (errors == 0) {
                ring.text = "✓"
                status.text = "Widgets à jour"
                Handler(Looper.getMainLooper()).postDelayed({ finish() }, 900)
            } else {
                status.append("\n\n$errors erreur(s). Touche l'écran pour réessayer.")
                layout.setOnClickListener { recreate() }
            }
        }
    }
}
