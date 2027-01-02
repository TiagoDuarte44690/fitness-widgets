package fr.fitness.widgets

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.Toast

// Pas de fenêtre : le bureau reste visible, seul l'anneau de progression apparaît au centre.
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        overridePendingTransition(0, 0)
        val ids = Refresher.widgetIds(this)
        if (ids.isEmpty()) {
            Toast.makeText(this, "Aucun widget sur l'écran d'accueil", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        val size = (120 * resources.displayMetrics.density).toInt()
        val ring = ProgressRingView(this).apply {
            background = android.graphics.drawable.GradientDrawable().apply { shape = android.graphics.drawable.GradientDrawable.OVAL; setColor(Color.parseColor("#E60B0813")) }
            text = "0 %"
        }
        setContentView(FrameLayout(this).apply {
            addView(ring, FrameLayout.LayoutParams(size, size, Gravity.CENTER))
        })
        var errors = 0
        Refresher.refresh(applicationContext, ids, { done, total, error ->
            if (error != null) errors++
            ring.text = (100 * done / total).toString() + " %"
            ring.animateTo(done.toFloat() / total)
        }) { failed ->
            ring.animateTo(1f)
            ring.text = "✓"
            if (failed > 0) Toast.makeText(applicationContext, "$failed widget(s) en échec", Toast.LENGTH_LONG).show()
            ring.postDelayed({ finish(); overridePendingTransition(0, 0) }, 500)
        }
    }
}
