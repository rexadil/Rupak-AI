package com.rex.rupak.bridge

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import android.telephony.SmsManager
import android.view.KeyEvent
import org.json.JSONObject

/**
 * Executes RUPAK Brain commands cleanly using official Android framework APIs.
 */
class CommandRouter(private val context: Context) {

    private val appPackages = mapOf(
        "youtube" to "com.google.android.youtube",
        "ইউটিউব" to "com.google.android.youtube",
        "chrome" to "com.android.chrome",
        "ক্রোম" to "com.android.chrome",
        "whatsapp" to "com.whatsapp",
        "হোয়াটসঅ্যাপ" to "com.whatsapp",
        "spotify" to "com.spotify.music",
        "স্পটিফাই" to "com.spotify.music"
    )

    fun execute(command: String, args: JSONObject): JSONObject {
        return try {
            when (command) {
                "open_app" -> handleOpenApp(args.optString("appName"))
                "device_setting" -> handleDeviceSetting(args)
                "media_control" -> handleMediaControl(args.optString("action"))
                "system_info" -> handleSystemInfo()
                "screen_capture" -> handleScreenCapture()
                "phone_call" -> handlePhoneCall(args.optString("recipient"))
                "send_sms_or_message" -> handleSms(
                    args.optString("recipient"),
                    args.optString("message")
                )
                "ui_automation" -> handleUiAutomation(args)
                else -> errorResult("CAPABILITY_MISSING", "অজানা অ্যান্ড্রয়েড কমান্ড: $command")
            }
        } catch (e: SecurityException) {
            errorResult("UNAUTHORIZED", "প্রয়োজনীয় Android পারমিশন দেওয়া নেই: ${e.message}")
        } catch (e: Exception) {
            errorResult("EXECUTION_FAILED", e.message ?: "অ্যান্ড্রয়েড কমান্ড ব্যর্থ হয়েছে।")
        }
    }

    private fun handleOpenApp(appName: String): JSONObject {
        val pkg = appPackages[appName.lowercase().trim()]
            ?: return errorResult("CAPABILITY_MISSING", "'$appName' প্যাকেজ পাওয়া যায়নি।")
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)
            ?: return errorResult("EXECUTION_FAILED", "'$appName' ইনস্টল করা নেই।")
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launchIntent)
        return successResult("$appName চালু করা হয়েছে।", JSONObject().put("package", pkg))
    }

    private fun handleDeviceSetting(args: JSONObject): JSONObject {
        val setting = args.optString("setting")
        val state = args.optString("state", "toggle")
        return when (setting) {
            "wifi" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val panelIntent = Intent(Settings.Panel.ACTION_WIFI).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(panelIntent)
                }
                successResult("Wi-Fi কন্ট্রোল প্যানেল খোলা হয়েছে।")
            }
            "flashlight" -> {
                val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
                val camId = cm.cameraIdList.firstOrNull()
                    ?: return errorResult("EXECUTION_FAILED", "ফ্ল্যাশলাইট পাওয়া যায়নি।")
                cm.setTorchMode(camId, state == "on")
                successResult(if (state == "on") "ফ্ল্যাশলাইট চালু হয়েছে।" else "ফ্ল্যাশলাইট বন্ধ হয়েছে।")
            }
            "volume" -> {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val dir = if (state == "down") AudioManager.ADJUST_LOWER else AudioManager.ADJUST_RAISE
                am.adjustStreamVolume(AudioManager.STREAM_MUSIC, dir, AudioManager.FLAG_SHOW_UI)
                successResult("ডিভাইসের ভলিউম সমন্বয় করা হয়েছে।")
            }
            else -> errorResult("CAPABILITY_MISSING", "সেটিংস '$setting' সরাসরি সমর্থিত নয়।")
        }
    }

    private fun handleMediaControl(action: String): JSONObject {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val keyCode = when (action) {
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "play_pause" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
            else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        }
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
        return successResult("মিডিয়া কমান্ড ($action) সম্পন্ন হয়েছে।")
    }

    private fun handleSystemInfo(): JSONObject {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val battery = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return successResult(
            "ফোনের ব্যাটারি বর্তমানে $battery%।",
            JSONObject().put("batteryPercent", battery).put("model", Build.MODEL)
        )
    }

    private fun handleScreenCapture(): JSONObject {
        val svc = RupakAccessibilityService.instance
            ?: return errorResult("CAPABILITY_MISSING", "Accessibility সার্ভিস চালু নেই।")
        val summary = svc.summarizeVisibleScreen()
        return successResult("স্ক্রিন তথ্য পড়া হয়েছে।", JSONObject().put("visibleText", summary))
    }

    private fun handlePhoneCall(recipient: String): JSONObject {
        val uri = Uri.parse("tel:${Uri.encode(recipient)}")
        val callIntent = Intent(Intent.ACTION_CALL, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(callIntent)
        return successResult("$recipient-কে কল করা হচ্ছে।")
    }

    private fun handleSms(recipient: String, message: String): JSONObject {
        val smsManager = SmsManager.getDefault()
        smsManager.sendTextMessage(recipient, null, message, null, null)
        return successResult("$recipient-কে SMS পাঠানো হয়েছে।")
    }

    private fun handleUiAutomation(args: JSONObject): JSONObject {
        val svc = RupakAccessibilityService.instance
            ?: return errorResult("CAPABILITY_MISSING", "UI অটোমেশনের জন্য Accessibility সার্ভিস সক্রিয় নয়।")
        val action = args.optString("action")
        val ok = when (action) {
            "tap" -> svc.tapByText(args.optString("targetText"))
            "type" -> svc.typeIntoFocusedField(args.optString("inputText"))
            "back" -> svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
            "home" -> svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
            "recents" -> svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
            else -> false
        }
        return if (ok) successResult("UI অ্যাকশন ($action) সম্পন্ন হয়েছে।")
        else errorResult("EXECUTION_FAILED", "স্ক্রিনে নির্ধারিত উপাদানটি পাওয়া যায়নি।")
    }

    private fun successResult(messageBn: String, data: JSONObject? = null): JSONObject =
        JSONObject().apply {
            put("success", true)
            put("messageBn", messageBn)
            if (data != null) put("data", data)
        }

    private fun errorResult(code: String, messageBn: String): JSONObject =
        JSONObject().apply {
            put("success", false)
            put("errorCode", code)
            put("error", "$code: $messageBn")
            put("messageBn", messageBn)
        }
}
