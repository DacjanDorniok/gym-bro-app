package com.dacjandorniok.gymbro

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import com.dacjandorniok.gymbro.Art.Font

/** Draws the training on the home screen widget and on the lock screen (Figma frames W1–W3). */
object Render {
    const val EXTRA_ACT = "act"
    private const val CH_LIVE = "live"
    private const val CH_REST = "rest_over"
    private const val N_LIVE = 1
    private const val N_REST = 2

    private const val ICE = 0xFFE7F2F6.toInt()
    private const val SKY = 0xFFA6D2E2.toInt()
    private const val MUTED = 0xFF79A1CA.toInt()
    private const val MINT = 0xFF47D5AA.toInt()
    private const val VOID = 0xFF040508.toInt()

    enum class Size { SMALL, COMPACT, FULL }

    /** Redraw everything and keep the alarm in step with the current rest. */
    fun refresh(ctx: Context) {
        val t = Training.load(ctx)
        alarm(ctx, t)
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (t.session != null) nm.notify(N_LIVE, live(ctx, t)) else { nm.cancel(N_LIVE); nm.cancel(N_REST) }
        if (t.resting) nm.cancel(N_REST)
        val wm = AppWidgetManager.getInstance(ctx)
        for (id in wm.getAppWidgetIds(ComponentName(ctx, TrainingWidget::class.java))) wm.updateAppWidget(id, widget(ctx, t, wm, id))
    }

    private fun widget(ctx: Context, t: Training, wm: AppWidgetManager, id: Int): RemoteViews {
        if (Build.VERSION.SDK_INT >= 31) return RemoteViews(mapOf(
            SizeF(180f, 50f) to views(ctx, t, Size.SMALL),
            SizeF(250f, 176f) to views(ctx, t, Size.COMPACT),
            SizeF(270f, 300f) to views(ctx, t, Size.FULL)))
        val h = wm.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180)
        return views(ctx, t, if (h >= 300) Size.FULL else if (h >= 172) Size.COMPACT else Size.SMALL)
    }

    // ---------- intents ----------
    private fun act(ctx: Context, what: String): PendingIntent = PendingIntent.getBroadcast(ctx, what.hashCode(),
        Intent(ctx, ActionReceiver::class.java).setAction("act.$what").putExtra(EXTRA_ACT, what), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun open(ctx: Context, target: String, planId: String? = null): PendingIntent = PendingIntent.getActivity(ctx, target.hashCode(),
        Intent(ctx, MainActivity::class.java).setAction("open.$target").putExtra("target", target).putExtra("planId", planId).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    // ---------- views ----------
    private fun RemoteViews.img(id: Int, b: Bitmap, say: String) { setImageViewBitmap(id, b); setContentDescription(id, say); setViewVisibility(id, View.VISIBLE) }
    private fun RemoteViews.show(id: Int, on: Boolean) = setViewVisibility(id, if (on) View.VISIBLE else View.GONE)
    private fun RemoteViews.tap(id: Int, pi: PendingIntent, say: String) { setOnClickPendingIntent(id, pi); setContentDescription(id, say) }
    private fun RemoteViews.main(ctx: Context, icon: Int, label: String, pi: PendingIntent, say: String = label, dp: Float = 13f) {
        setImageViewResource(R.id.main_icon, icon)
        setImageViewBitmap(R.id.main_label, Art.text(ctx, label.uppercase(), Font.BUTTON, dp, VOID, 190f, .06f))
        tap(R.id.main, pi, say)
    }

    fun views(ctx: Context, t: Training, size: Size, inNotification: Boolean = false): RemoteViews {
        val v = RemoteViews(ctx.packageName, when (size) { Size.SMALL -> R.layout.live_small; Size.COMPACT -> R.layout.live_compact; Size.FULL -> R.layout.live_full })
        fun txt(s: String, f: Font, dp: Float, c: Int, max: Float = 210f, sp: Float = 0f) = Art.text(ctx, s, f, dp, c, max, sp)
        val small = size == Size.SMALL; val full = size == Size.FULL
        val title = if (small) 16f else 18f
        v.setInt(R.id.root, "setBackgroundResource", if (inNotification) R.drawable.bg_card_note else R.drawable.bg_card)

        if (t.session == null) return idle(ctx, t, v, size)

        val s = t.session!!
        v.setOnClickPendingIntent(R.id.root, open(ctx, "live"))
        // total time, ticking by itself
        if (!small) { v.show(R.id.total, true); v.setChronometer(R.id.total, SystemClock.elapsedRealtime() - (System.currentTimeMillis() - t.startedAt), null, true) }
        if (full) v.img(R.id.plan, txt(s.optString("name"), Font.BODY, 12f, SKY), s.optString("name"))

        if (t.count == 0 || t.finished) { // W3
            val none = t.count == 0
            val name = if (none) "No exercises yet" else if (s.has("planId")) "All exercises done" else "No exercises left"
            val sub = if (none) "Add your first exercise" else if (full) "Finish and save it, or add another exercise." else "Finish it or add another one"
            v.img(R.id.name, txt(name, Font.DISPLAY, title, ICE), name); v.img(R.id.sub, txt(sub, Font.BODY, if (small) 12f else 13f, SKY, if (full) 290f else 210f), sub)
            v.show(R.id.steppers, false); v.show(R.id.rest, false); v.show(R.id.small_rest, false)
            if (small) { v.setImageViewResource(R.id.main_icon, if (none) R.drawable.ic_plus_dark else R.drawable.ic_check_dark); v.tap(R.id.main, open(ctx, if (none) "addExercise" else "finish"), if (none) "Add exercise" else "Finish"); return v }
            v.show(R.id.position, false); v.show(R.id.icons, false); v.show(R.id.second, !none)
            v.setImageViewBitmap(R.id.second_label, txt("ADD EXERCISE", Font.BUTTON, 13f, MINT, 120f, .06f)); v.tap(R.id.second, open(ctx, "addExercise"), "Add exercise")
            if (none) v.main(ctx, R.drawable.ic_plus_dark, "Add exercise", open(ctx, "addExercise")) else v.main(ctx, R.drawable.ic_check_dark, "Finish", open(ctx, "finish"))
            return v
        }

        val name = t.entry!!.optString("name")
        val pos = if (t.setIndex >= 0) "Set ${t.setIndex + 1} of ${t.setCount}" else "All sets done"
        v.img(R.id.name, txt(name, Font.DISPLAY, title, ICE, if (small) 170f else 220f), name)
        val resting = t.resting; val hasSet = t.setIndex >= 0

        if (small) {
            val sub = if (hasSet && !resting) "$pos · ${t.setText}" else pos
            v.img(R.id.sub, txt(sub, Font.BODY, 12f, MINT, 190f), sub)
            v.show(R.id.small_rest, resting); if (resting) countdown(v, R.id.small_rest, t)
            v.setImageViewResource(R.id.main_icon, if (resting) R.drawable.ic_skip_dark else if (hasSet) R.drawable.ic_check_dark else R.drawable.ic_arrow_right_dark)
            v.tap(R.id.main, act(ctx, if (resting) "restskip" else if (hasSet) "done" else "next"), if (resting) "Skip rest" else if (hasSet) "Complete set" else "Next exercise")
            return v
        }

        v.img(R.id.sub, txt(pos, Font.BODY, 13f, MINT), pos)
        v.show(R.id.second, false); v.show(R.id.position, true)
        "${t.current + 1}/${t.count}".let { v.img(R.id.position, txt(it, Font.MONO, 17f, MUTED), "Exercise ${t.current + 1} of ${t.count}") }
        v.show(R.id.steppers, !resting && hasSet); v.show(R.id.rest, resting); v.show(R.id.icons, !resting && hasSet)
        if (resting) {
            countdown(v, R.id.rest_time, t)
            v.img(R.id.rest_less, txt("−15 S", Font.BUTTON, 13f, ICE, 80f, .06f), "15 seconds less"); v.tap(R.id.rest_less, act(ctx, "rest-"), "15 seconds less")
            v.img(R.id.rest_more, txt("+15 S", Font.BUTTON, 13f, ICE, 80f, .06f), "15 seconds more"); v.tap(R.id.rest_more, act(ctx, "rest+"), "15 seconds more")
            if (full) { val n = "Next: ${pos.lowercase()} · ${t.setText}"; v.img(R.id.rest_next, txt(n, Font.BODY, 13f, SKY, 290f), n) }
            v.main(ctx, R.drawable.ic_skip_dark, "Skip rest", act(ctx, "restskip"))
            return v
        }
        if (!hasSet) { v.main(ctx, R.drawable.ic_arrow_right_dark, "Next exercise", act(ctx, "next")); return v }

        val big = if (full) 28f else if (t.weight >= 100 && t.weight % 1 != 0.0) 17f else 20f
        val w = Training.num(t.weight); val r = t.reps.toString()
        val wl = if (t.bodyWeight) (if (full) "Extra weight in kg" else "+ kg") else if (full) "Weight in kg" else "kg"; val rl = if (t.timed) (if (full) "Seconds" else "sec") else (if (full) "Reps" else "reps")
        v.img(R.id.w_label, txt(wl, Font.BODY, 12f, MUTED), wl); v.img(R.id.w_value, txt(w, Font.MONO_BOLD, big, ICE, 100f), "$w kg")
        v.img(R.id.r_label, txt(rl, Font.BODY, 12f, MUTED), rl); v.img(R.id.r_value, txt(r, Font.MONO_BOLD, big, ICE, 100f), "$r $rl")
        v.tap(R.id.w_minus, act(ctx, "w-"), "Less weight"); v.tap(R.id.w_plus, act(ctx, "w+"), "More weight")
        v.tap(R.id.r_minus, act(ctx, "r-"), "Fewer reps"); v.tap(R.id.r_plus, act(ctx, "r+"), "More reps")
        // W1 "Same as last" while nothing was changed, W2 "Log 12 kg × 15" after a change
        if (t.unchanged) v.main(ctx, R.drawable.ic_repeat_dark, "Same as last", act(ctx, "done"), dp = if (full) 13f else 12f)
        else v.main(ctx, R.drawable.ic_check_dark, if (full) "Log ${t.setText}" else "Log set", act(ctx, "done"), "Log ${t.setText}")
        v.tap(R.id.add, act(ctx, "add"), "Add set"); v.tap(R.id.skip, act(ctx, "skip"), "Skip set"); v.tap(R.id.next, act(ctx, "next"), "Next exercise")
        v.show(R.id.next, t.count > 1)
        return v
    }

    private fun countdown(v: RemoteViews, id: Int, t: Training) {
        v.setChronometerCountDown(id, true)
        v.setChronometer(id, SystemClock.elapsedRealtime() + (t.restUntil - System.currentTimeMillis()) + 900, null, true)
    }

    /** No training running: today's plan with a start button. */
    private fun idle(ctx: Context, t: Training, v: RemoteViews, size: Size): RemoteViews {
        val i = t.idle; val small = size == Size.SMALL; val full = size == Size.FULL
        val name = i?.optString("name") ?: "Gym Bro"
        val sub = i?.let { if (small) it.optString("when") else it.optString("sub") } ?: if (t.signedOut) "Open the app to sign in" else "Plan your first training"
        v.img(R.id.name, Art.text(ctx, name, Font.DISPLAY, if (small) 16f else if (full) 28f else 22f, ICE, if (small) 170f else 270f), name)
        v.img(R.id.sub, Art.text(ctx, sub, Font.BODY, if (small) 12f else 13f, if (small) MINT else SKY, 270f), sub)
        val start = if (i != null) open(ctx, "start", i.optString("planId")) else open(ctx, "home")
        v.setOnClickPendingIntent(R.id.root, open(ctx, "home"))
        v.show(R.id.small_rest, false)
        if (small) { v.setImageViewResource(R.id.main_icon, if (i != null) R.drawable.ic_play_dark else R.drawable.ic_arrow_right_dark); v.tap(R.id.main, start, if (i != null) "Start training" else "Open Gym Bro"); return v }
        for (x in intArrayOf(R.id.steppers, R.id.rest, R.id.icons, R.id.second, R.id.position, R.id.total)) v.show(x, false)
        if (full) (i?.optString("when") ?: "Gym Bro").let { v.img(R.id.plan, Art.text(ctx, it, Font.BODY, 12f, MINT), it) }
        v.main(ctx, if (i != null) R.drawable.ic_play_dark else R.drawable.ic_arrow_right_dark, if (i != null) "Start training" else "Open Gym Bro", start)
        return v
    }

    // ---------- lock screen ----------
    fun channels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_LIVE, "Running training", NotificationManager.IMPORTANCE_DEFAULT).apply {
            description = "Log sets from the lock screen"; setSound(null, null); enableVibration(false); setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
        nm.createNotificationChannel(NotificationChannel(CH_REST, "Rest is over", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Sound and vibration when it is time for the next set"; enableVibration(true); vibrationPattern = longArrayOf(0, 250, 120, 250, 120, 400); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()) })
    }

    private fun live(ctx: Context, t: Training): Notification {
        channels(ctx)
        return NotificationCompat.Builder(ctx, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat).setColor(MINT)
            .setContentTitle(t.entry?.optString("name") ?: t.session!!.optString("name"))
            .setContentText(if (t.setIndex >= 0) "Set ${t.setIndex + 1} of ${t.setCount} · ${t.setText}" else "All exercises done")
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(views(ctx, t, Size.SMALL, true))
            .setCustomBigContentView(views(ctx, t, Size.COMPACT, true))
            .setContentIntent(open(ctx, "live"))
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT).build()
    }

    fun ring(ctx: Context, t: Training) {
        channels(ctx)
        val what = t.entry?.let { "${it.optString("name")} · set ${t.setIndex + 1} of ${t.setCount} · ${t.setText}" } ?: ""
        ctx.getSystemService(NotificationManager::class.java).notify(N_REST, NotificationCompat.Builder(ctx, CH_REST)
            .setSmallIcon(R.drawable.ic_stat).setColor(MINT).setContentTitle("Rest is over").setContentText(what)
            .setContentIntent(open(ctx, "live")).setAutoCancel(true).setTimeoutAfter(60_000)
            .setCategory(NotificationCompat.CATEGORY_ALARM).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setPriority(NotificationCompat.PRIORITY_HIGH).build())
    }

    private fun alarm(ctx: Context, t: Training) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        val pi = PendingIntent.getBroadcast(ctx, 77, Intent(ctx, ActionReceiver::class.java).setAction("rest.end").putExtra("until", t.restUntilRaw), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        if (!t.resting) { am.cancel(pi); return }
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.restUntil, pi)
        else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.restUntil, pi)
    }
}
