package fr.fitness.widgets

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import android.view.Gravity
import android.widget.TextView

// Choix du widget Scriptable à afficher lors de l'ajout sur l'écran d'accueil.
class ConfigActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        val id = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID
        )
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Widget")
            .setItems(Catalog.all.map { it.label }.toTypedArray()) { _, index ->
                Catalog.save(this, id, index)
                val manager = AppWidgetManager.getInstance(this)
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
                Refresher.showCached(this, manager, id)
                val text = TextView(this).apply { textSize = 18f; gravity = Gravity.CENTER; text = "Chargement…" }
                setContentView(text)
                Refresher.refresh(this, listOf(id), { _, _, _ -> }) { finish() }
            }
            .setOnCancelListener { finish() }
            .show()
    }
}
