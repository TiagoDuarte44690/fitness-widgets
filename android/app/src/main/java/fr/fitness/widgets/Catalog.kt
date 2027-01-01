package fr.fitness.widgets

import android.content.Context

data class WidgetDef(val label: String, val script: String, val family: String)

object Catalog {
    val all = listOf(
        WidgetDef("Objectif", "objectif/objectif.js", "medium"),
        WidgetDef("Volume", "volume/volume.js", "medium"),
        WidgetDef("Répartition", "repartition/repartition.js", "medium"),
        WidgetDef("Challenges", "challenges/challenges.js", "medium"),
        WidgetDef("Défi week-end", "challenges/weekend.js", "small"),
        WidgetDef("Palier", "challenges/palier.js", "small"),
        WidgetDef("Maximums", "challenges/maximum.js", "small"),
        WidgetDef("Régularité", "regularite/regularite.js", "medium"),
        WidgetDef("Mois", "regularite/mois.js", "small"),
        WidgetDef("Charge", "regularite/charge.js", "small")
    )

    private fun prefs(context: Context) =
        context.getSharedPreferences("widgets", Context.MODE_PRIVATE)

    fun save(context: Context, widgetId: Int, index: Int) =
        prefs(context).edit().putInt("w$widgetId", index).apply()

    fun load(context: Context, widgetId: Int): WidgetDef? =
        all.getOrNull(prefs(context).getInt("w$widgetId", -1))
}
