package fr.fitness.widgets

import android.app.Activity
import android.os.Bundle
import android.widget.Toast

// Toucher l'icône ne montre aucun écran : l'activité est transparente, on reste sur le bureau.
// La progression s'affiche en barre de chargement en bas de chaque widget.
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val ids = Refresher.widgetIds(this)
        if (ids.isEmpty()) {
            Toast.makeText(this, "Aucun widget sur l'écran d'accueil", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        val app = applicationContext
        Refresher.showProgress(app, ids, 0)
        Refresher.refresh(app, ids, { done, total, _ ->
            Refresher.showProgress(app, ids, 100 * done / total)
        }) { errors ->
            Refresher.showProgress(app, ids, null)
            if (errors > 0) Toast.makeText(app, "$errors widget(s) en échec", Toast.LENGTH_LONG).show()
            finish()
        }
    }
}
