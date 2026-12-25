package com.dacjandorniok.gymbro

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import android.util.TypedValue
import kotlin.math.ceil

/** Widgets cannot load custom fonts, so texts in the app's typefaces are drawn as small bitmaps. */
object Art {
    enum class Font(val file: String) { DISPLAY("chakra_600.ttf"), BUTTON("chakra_700.ttf"), BODY("inter_500.ttf"), MONO("mono_500.ttf"), MONO_BOLD("mono_700.ttf") }
    private val faces = HashMap<Font, Typeface>()
    private fun face(ctx: Context, f: Font) = faces.getOrPut(f) { Typeface.createFromAsset(ctx.assets, "fonts/${f.file}") }

    fun text(ctx: Context, s: String, f: Font, dp: Float, color: Int, maxDp: Float = 300f, spacing: Float = 0f): Bitmap {
        val m = ctx.resources.displayMetrics
        fun px(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, m)
        val p = TextPaint(TextPaint.ANTI_ALIAS_FLAG or TextPaint.SUBPIXEL_TEXT_FLAG).apply { typeface = face(ctx, f); textSize = px(dp); this.color = color; letterSpacing = spacing }
        val t = TextUtils.ellipsize(s, p, px(maxDp), TextUtils.TruncateAt.END).toString()
        val fm = p.fontMetrics
        val b = Bitmap.createBitmap(maxOf(1, ceil(p.measureText(t)).toInt() + 1), maxOf(1, ceil(fm.descent - fm.ascent).toInt()), Bitmap.Config.ARGB_8888)
        b.density = m.densityDpi
        Canvas(b).drawText(t, 0f, -fm.ascent, p)
        return b
    }
}
