package com.dacjandorniok.gymbro

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/** Buttons on the widget and lock screen, and the alarm at the end of a rest. */
class ActionReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, i: Intent) {
        val t = Training.load(ctx)
        if (i.action == "rest.end") {
            val until = i.getStringExtra("until") ?: return
            if (t.restUntilRaw != until) return
            restOver(ctx, t, until)
            // While the app is on screen it ends the rest itself and tells us.
            if (!MainActivity.visible) { t.act("restend"); MainActivity.push(t) }
        } else {
            val what = i.getStringExtra(Render.EXTRA_ACT) ?: return
            t.act(what); MainActivity.push(t)
        }
        Render.refresh(ctx)
    }
    companion object {
        fun restOver(ctx: Context, t: Training, until: String) { if (t.rang == until) return; t.rang = until; t.save(); Render.ring(ctx, t) }
    }
}

class BootReceiver : BroadcastReceiver() { override fun onReceive(ctx: Context, i: Intent) = Render.refresh(ctx) }

class TrainingWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, m: AppWidgetManager, ids: IntArray) = Render.refresh(ctx)
    override fun onAppWidgetOptionsChanged(ctx: Context, m: AppWidgetManager, id: Int, o: Bundle) = Render.refresh(ctx)
}
