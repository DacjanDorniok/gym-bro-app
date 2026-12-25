package com.dacjandorniok.gymbro

import android.Manifest
import android.annotation.SuppressLint
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

/** Shows the Gym Bro web app and connects it to the widget. */
class MainActivity : ComponentActivity() {
    companion object {
        @Volatile var visible = false; private set
        private var proxy: JavaScriptReplyProxy? = null
        /** Hand the current state to the web app, if it is loaded. */
        fun push(t: Training) = proxy?.let { p ->
            p.postMessage(JSONObject().put("type", "state").put("id", t.id ?: JSONObject.NULL).put("session", t.session ?: JSONObject.NULL).put("rev", t.rev).put("dirty", t.dirty).toString())
        }
        private fun send(m: JSONObject) = proxy?.postMessage(m.toString())
    }

    private lateinit var web: WebView
    private var pendingOpen: JSONObject? = null
    private var sat = 0f; private var sab = 0f
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var saveText: String? = null
    private val pick = registerForActivityResult(ActivityResultContracts.GetContent()) { u -> chooser?.onReceiveValue(if (u != null) arrayOf(u) else null); chooser = null }
    private val create = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { u ->
        val t = saveText; saveText = null
        if (u != null && t != null) contentResolver.openOutputStream(u)?.use { it.write(t.toByteArray()) }
    }
    private val askNotify = registerForActivityResult(ActivityResultContracts.RequestPermission()) { Render.refresh(this) }
    private val url = Uri.parse(BuildConfig.APP_URL)
    private val origin = "${url.scheme}://${url.host}" + if (url.port > 0) ":${url.port}" else ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply { isAppearanceLightStatusBars = false; isAppearanceLightNavigationBars = false }
        if (Build.VERSION.SDK_INT < 35) { @Suppress("DEPRECATION") window.statusBarColor = Color.TRANSPARENT; @Suppress("DEPRECATION") window.navigationBarColor = Color.TRANSPARENT }
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        Render.channels(this)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        web = WebView(this).apply {
            setBackgroundColor(0xFF0A0E15.toInt())
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true; settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.textZoom = 100
        }
        val root = FrameLayout(this).apply { setBackgroundColor(0xFF0A0E15.toInt()); addView(web) }
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, i ->
            val bars = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); val ime = i.getInsets(WindowInsetsCompat.Type.ime())
            val d = resources.displayMetrics.density
            sat = bars.top / d; sab = if (ime.bottom > 0) 0f else bars.bottom / d
            v.setPadding(0, 0, 0, ime.bottom) // the page ends above the keyboard
            insets(); WindowInsetsCompat.CONSUMED
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.host == url.host && (r.url.path ?: "").startsWith(url.path ?: "/")) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, r.url)) }; return true
            }
            override fun onPageStarted(v: WebView, u: String, f: Bitmap?) { if (u.startsWith(BuildConfig.APP_URL)) failed = false }
            override fun onPageCommitVisible(v: WebView, u: String) = insets()
            override fun onPageFinished(v: WebView, u: String) = insets()
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) { Log.w("GymBro", "load failed: ${e.errorCode} ${e.description}"); offline(e.description.toString()) } }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                chooser?.onReceiveValue(null); chooser = cb
                pick.launch(if (p.acceptTypes.any { it.startsWith("image") }) "image/*" else "*/*"); return true
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
            WebViewCompat.addWebMessageListener(web, "GymBroNative", setOf(origin)) { _, m, _, main, p -> if (main) m.data?.let { proxy = p; receive(JSONObject(it)) } }
        else Toast.makeText(this, "Update “Android System WebView” in the Play Store to use the widget.", Toast.LENGTH_LONG).show()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (proxy != null) send(JSONObject().put("type", "back")) else moveTaskToBack(true) }
        })
        opened(intent)
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(network)
        load()
    }

    private fun insets() = web.evaluateJavascript("(()=>{const s=document.documentElement.style;s.setProperty('--sat','${sat}px');s.setProperty('--sab','${sab}px')})()", null)

    private var failed = false
    private fun offline(why: String) { failed = true; page("No connection", "Gym Bro needs the internet the first time you open it. After that it also works offline.", "Try again", BuildConfig.APP_URL, why) }
    private fun page(title: String, text: String, button: String, link: String, small: String = "") = web.loadDataWithBaseURL(null, """<meta name="viewport" content="width=device-width"><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#0a0e15;color:#e7f2f6;font:16px sans-serif;text-align:center">
        <b style="font-size:22px">$title</b><span style="color:#a6d2e2;max-width:280px;line-height:1.45">$text</span>
        <a href="$link" style="background:#47d5aa;color:#040508;padding:14px 28px;border-radius:9px;font-weight:700;text-decoration:none">$button</a><small style="color:#4e6aa2">$small</small></body>""", "text/html", "utf-8", null)

    /** Load again by itself as soon as there is a connection. */
    private val network = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(n: Network, c: NetworkCapabilities) { if (failed && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) runOnUiThread { if (failed) { failed = false; web.loadUrl(BuildConfig.APP_URL) } } }
    }
    private fun load() {
        val v = WebViewCompat.getCurrentWebViewPackage(this)
        val major = v?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0
        if (major in 1..110) page("Update needed", "This phone's web engine is too old for Gym Bro. Update “Android System WebView” and “Chrome” in the Play Store, then open the app again.", "Open Play Store", "https://play.google.com/store/apps/details?id=${v?.packageName}", "Version ${v?.versionName}")
        else web.loadUrl(BuildConfig.APP_URL)
    }

    private fun receive(m: JSONObject) {
        val t = Training.load(this)
        when (m.optString("type")) {
            "pull" -> { push(t); pendingOpen?.let { send(it) }; pendingOpen = null }
            "ack" -> t.ack(m.optInt("rev"))
            "session" -> {
                val before = t.restUntilRaw; val until = t.restUntil
                if (!t.fromWeb(m)) { push(t); return }
                // The app ended a rest that ran out (not skipped): ring, unless the alarm already did.
                if (before != null && t.restUntilRaw == null && t.session != null && until <= System.currentTimeMillis() + 400) ActionReceiver.restOver(this, t, before)
                Render.refresh(this)
                if (t.session != null && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !asked) { asked = true; askNotify.launch(Manifest.permission.POST_NOTIFICATIONS) }
            }
            "signedOut" -> { t.signOut(); Render.refresh(this) }
            "awake" -> if (m.optBoolean("on")) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            "share" -> startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, m.optString("title")).putExtra(Intent.EXTRA_TEXT, m.optString("text")), null))
            "saveFile" -> { saveText = m.optString("text"); create.launch(m.optString("name")) }
            "addWidget" -> {
                val wm = AppWidgetManager.getInstance(this)
                if (!wm.isRequestPinAppWidgetSupported || !wm.requestPinAppWidget(ComponentName(this, TrainingWidget::class.java), null, null))
                    Toast.makeText(this, "Hold an empty spot on your Home Screen, tap Widgets and choose Gym Bro.", Toast.LENGTH_LONG).show()
            }
            "exit" -> moveTaskToBack(true)
        }
    }
    private var asked = false

    private fun opened(i: Intent?) {
        val target = i?.getStringExtra("target") ?: return
        i.removeExtra("target")
        val m = JSONObject().put("type", "open").put("target", target).put("planId", i.getStringExtra("planId"))
        if (proxy != null) send(m) else pendingOpen = m
    }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); opened(i) }
    override fun onStart() { super.onStart(); visible = true }
    override fun onStop() { visible = false; super.onStop() }
    override fun onDestroy() { proxy = null; getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(network); web.destroy(); super.onDestroy() }
}
