package fr.fitness.widgets

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.view.animation.DecelerateInterpolator

// Anneau de progression animé : l'arc rose avance en douceur vers la valeur cible.
class ProgressRingView(context: Context) : android.view.View(context) {
    private val stroke = 14f * resources.displayMetrics.density
    private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeWidth = stroke; color = Color.parseColor("#2A2440")
    }
    private val arc = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeWidth = stroke; strokeCap = Paint.Cap.ROUND
        color = Color.parseColor("#FF2E93")
    }
    private val label = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE; textAlign = Paint.Align.CENTER
        textSize = 40f * resources.displayMetrics.scaledDensity; isFakeBoldText = true
    }
    private val oval = RectF()
    private var shown = 0f
    var text = "0 %"
        set(value) { field = value; invalidate() }

    fun animateTo(fraction: Float) {
        ValueAnimator.ofFloat(shown, fraction.coerceIn(0f, 1f)).apply {
            duration = 500
            interpolator = DecelerateInterpolator()
            addUpdateListener { shown = it.animatedValue as Float; invalidate() }
            start()
        }
    }

    override fun onDraw(canvas: Canvas) {
        val pad = stroke
        oval.set(pad, pad, width - pad, height - pad)
        canvas.drawArc(oval, 0f, 360f, false, track)
        canvas.drawArc(oval, -90f, 360f * shown, false, arc)
        canvas.drawText(text, width / 2f, height / 2f + label.textSize / 3f, label)
    }
}
