package fr.fitness.widgets

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.TextView

// Ouvrir l'appli actualise tous les widgets, puis la referme.
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = TextView(this).apply {
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#0B0813"))
            gravity = Gravity.CENTER
            textSize = 18f
            setPadding(48, 48, 48, 48)
        }
        setContentView(text)
        val ids = Refresher.widgetIds(this)
        if (ids.isEmpty()) {
            text.text = "Aucun widget placé sur l'écran d'accueil"
            return
        }
        val failures = StringBuilder()
        Refresher.refresh(this, ids, { done, total, error ->
            if (error != null) failures.append("\n").append(error)
            text.text = "Actualisation $done/$total$failures"
        }) { errors ->
            if (errors == 0) finish() else text.append("\n\nTermine avec $errors erreur(s). Touche pour réessayer.")
        }
    }
}
