package hk.hype.recorder

import android.content.Intent
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : TauriActivity() {
  private var signInPage: JavaScriptReplyProxy? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    // Page zoom is disabled globally; maps and photos implement their own touch transforms.
    webView.settings.setSupportZoom(false)
    webView.settings.builtInZoomControls = false
    webView.settings.displayZoomControls = false
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
    // Consume one gallery history entry so system Back returns to its underlying record or map.
    val photoBack = object : OnBackPressedCallback(false) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("window.history.back()", null)
      }
    }
    WebViewCompat.addWebMessageListener(webView, "RecorderPhotoViewer", setOf("http://tauri.localhost")) {
      _, message, _, mainFrame, _ ->
      if (mainFrame) {
        val open = message.data == "open"
        if (open != photoBack.isEnabled) {
          photoBack.isEnabled = open
          if (open) onBackPressedDispatcher.addCallback(this, photoBack) else photoBack.remove()
        }
      }
    }
    // Only the bundled app's main frame may receive an authorization response.
    WebViewCompat.addWebMessageListener(webView, "RecorderSignIn", setOf("http://tauri.localhost")) {
      _, message, _, mainFrame, reply ->
      if (mainFrame && message.data == "ready") {
        signInPage = reply
        deliverSignIn()
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    deliverSignIn()
  }

  private fun deliverSignIn() {
    val uri = intent.data ?: return
    if (intent.action != Intent.ACTION_VIEW || uri.scheme != BuildConfig.RECORDER_SIGN_IN_SCHEME ||
      uri.encodedAuthority != "signin" || uri.encodedPath != "/return") return
    val page = signInPage ?: return
    page.postMessage(uri.toString())
    intent.data = null
  }
}
