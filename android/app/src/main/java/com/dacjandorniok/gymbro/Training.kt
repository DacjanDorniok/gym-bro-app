package com.dacjandorniok.gymbro

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/**
 * The running training, mirrored from the web app (same JSON as `Session` in src/lib/types.ts).
 * The widget and the lock screen controls change it here with the same rules as src/screens/Live.tsx.
 * Every change made here raises `rev`; the web app takes it over and acknowledges it.
 */
class Training private constructor(private val prefs: SharedPreferences) {
    companion object {
        fun load(ctx: Context) = Training(ctx.applicationContext.getSharedPreferences("training", Context.MODE_PRIVATE))
        fun num(v: Double): String = if (v == Math.floor(v)) v.toLong().toString() else "%.2f".format(java.util.Locale.US, v).trimEnd('0').trimEnd('.')
        fun rest(sec: Int) = when { sec < 120 -> "$sec s"; sec % 60 == 0 -> "${sec / 60} min"; else -> "${sec / 60}:${"%02d".format(sec % 60)} min" }
    }

    var id: String? = prefs.getString("id", null); private set
    var session: JSONObject? = prefs.getString("session", null)?.let { JSONObject(it) }; private set
    private var ex = JSONObject(prefs.getString("ex", "{}")!!)
    private var step = prefs.getFloat("step", 2.5f).toDouble()
    var idle: JSONObject? = prefs.getString("idle", null)?.let { JSONObject(it) }; private set
    var signedOut = prefs.getBoolean("signedOut", true); private set
    var rev = prefs.getInt("rev", 0); private set
    private var acked = prefs.getInt("acked", 0)
    val dirty get() = rev > acked
    /** The rest that already rang, so it never rings twice. */
    var rang: String? = prefs.getString("rang", null)
    private var base = JSONObject(prefs.getString("base", "{}")!!)

    @Synchronized fun save() {
        trackBase()
        prefs.edit().putString("id", id).putString("session", session?.toString()).putString("ex", ex.toString()).putFloat("step", step.toFloat())
            .putString("idle", idle?.toString()).putBoolean("signedOut", signedOut).putInt("rev", rev).putInt("acked", acked)
            .putString("rang", rang).putString("base", base.toString()).commit()
    }

    // ---------- from the web app ----------
    fun fromWeb(m: JSONObject): Boolean {
        if (dirty && m.optInt("seen") < rev) return false // the web app has not seen our latest change yet
        id = m.optString("id").takeIf { !m.isNull("id") }
        session = m.optJSONObject("session"); ex = m.optJSONObject("ex") ?: JSONObject(); step = m.optDouble("step", 2.5)
        idle = m.optJSONObject("idle"); signedOut = false; save(); return true
    }
    fun ack(r: Int) { acked = maxOf(acked, r); save() }
    fun signOut() { id = null; session = null; idle = null; signedOut = true; acked = rev; save() }

    // ---------- reading ----------
    private val entries: JSONArray get() = session?.optJSONArray("entries") ?: JSONArray()
    val count get() = entries.length()
    val current get() = session?.optInt("current") ?: 0
    val entry: JSONObject? get() = entries.optJSONObject(current)
    private fun sets(e: JSONObject?) = e?.optJSONArray("sets") ?: JSONArray()
    private fun open(e: JSONObject?): Int { val s = sets(e); for (i in 0 until s.length()) if (!s.getJSONObject(i).optBoolean("done")) return i; return -1 }
    val setIndex get() = open(entry)
    val setCount get() = sets(entry).length()
    val set: JSONObject? get() = setIndex.takeIf { it >= 0 }?.let { sets(entry).getJSONObject(it) }
    val weight get() = set?.optDouble("w", 0.0) ?: 0.0
    val reps get() = set?.optInt("r") ?: 0
    private fun meta(e: JSONObject?) = ex.optJSONObject(e?.optString("exerciseId") ?: "")
    val bodyWeight get() = meta(entry)?.optBoolean("bw") ?: false
    val timed get() = meta(entry)?.optBoolean("timed") ?: false
    val finished get() = session != null && nextOpen(current) < 0
    val startedAt: Long get() = Instant.parse(session!!.getString("startedAt")).toEpochMilli()
    val restUntilRaw: String? get() = session?.optString("restUntil")?.takeIf { it.isNotEmpty() && it != "null" }
    val restUntil: Long get() = restUntilRaw?.let { Instant.parse(it).toEpochMilli() } ?: 0
    val resting get() = restUntil > System.currentTimeMillis()

    /** "80 kg × 8", "+10 kg × 8", "12 reps", "60 s" */
    val setText: String get() {
        val r = if (timed) "$reps s" else "$reps"
        if (bodyWeight && weight == 0.0) return if (timed) r else "$reps reps"
        return "${if (bodyWeight) "+" else ""}${num(weight)} kg × $r"
    }
    /** True while the set still has the planned values: the button then says "Same as last". */
    val unchanged get() = base.optString("k") == key() && base.optDouble("w") == weight && base.optInt("r") == reps
    private fun key() = "$id/$current/$setIndex"
    private fun trackBase() { if (session != null && base.optString("k") != key()) base = JSONObject().put("k", key()).put("w", weight).put("r", reps) }

    private fun nextOpen(from: Int): Int { val n = count; for (k in 1..n) { val i = (from + k) % n; if (open(entries.optJSONObject(i)) >= 0) return i }; return -1 }

    // ---------- changes from the widget ----------
    fun act(what: String) {
        val s = session ?: return
        when (what) {
            "w+", "w-", "r+", "r-" -> if (set != null) {
                val up = what[1] == '+'
                if (what[0] == 'w') change("w", num(maxOf(0.0, weight + if (up) step else -step)).toDouble())
                else change("r", maxOf(0, reps + (if (timed) 5 else 1) * (if (up) 1 else -1)).toDouble())
            }
            "done" -> set?.let {
                it.put("done", true).put("at", Instant.now().toString())
                val own = entry!!
                val sec = s.optInt("rest").let { b -> if (b > 0 && own.has("rest") && !own.isNull("rest")) own.optInt("rest") else b }
                advance(s)
                if (open(entry) >= 0 && sec > 0) startRest(s, sec) else clearRest(s)
            }
            "skip" -> if (set != null) { sets(entry).remove(setIndex); advance(s); clearRest(s) }
            "add" -> entry?.let { val a = sets(it); val l = a.optJSONObject(a.length() - 1); a.put(JSONObject().put("w", l?.optDouble("w") ?: 0.0).put("r", l?.optInt("r") ?: 10).put("done", false)) }
            "next" -> { val n = nextOpen(current); if (n >= 0) s.put("current", n); clearRest(s) }
            "rest+", "rest-" -> if (resting) {
                val d = if (what == "rest+") 15000L else -15000L
                val left = maxOf(1000L, restUntil - System.currentTimeMillis() + d)
                s.put("restUntil", Instant.ofEpochMilli(System.currentTimeMillis() + left).toString())
                s.put("restTotal", maxOf(left / 1000.0, s.optDouble("restTotal", 0.0) + d / 1000.0))
            }
            "restskip", "restend" -> clearRest(s)
            else -> return
        }
        rev++; save()
    }
    private fun advance(s: JSONObject) { if (open(entry) < 0) { val n = nextOpen(current); if (n >= 0) s.put("current", n) } }
    private fun startRest(s: JSONObject, sec: Int) { s.put("restUntil", Instant.now().plusSeconds(sec.toLong()).toString()).put("restTotal", sec) }
    private fun clearRest(s: JSONObject) { s.remove("restUntil"); s.remove("restTotal") }
    /** Like in the app: a new value carries over to the following sets that had the same one. */
    private fun change(k: String, v: Double) {
        val a = sets(entry); val at = setIndex; val old = a.getJSONObject(at).optDouble(k)
        for (i in at until a.length()) a.getJSONObject(i).let { if (i == at || (!it.optBoolean("done") && it.optDouble(k) == old)) { if (k == "r") it.put(k, v.toInt()) else it.put(k, v) } }
    }
}
