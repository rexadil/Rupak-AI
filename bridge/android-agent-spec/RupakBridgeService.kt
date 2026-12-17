package com.rex.rupak.bridge

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import okhttp3.*
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.*

/**
 * Persistent ForegroundService linking Android hardware to RUPAK Server `/bridge`.
 */
class RupakBridgeService : Service() {

    private val client = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    private var webSocket: WebSocket? = null
    private val scheduler = Executors.newSingleThreadScheduledExecutor()
    private var heartbeatTask: ScheduledFuture<*>? = null
    private lateinit var commandRouter: CommandRouter

    companion object {
        const val CHANNEL_ID = "rupak_bridge_channel"
        const val EXTRA_BRIDGE_URL = "bridge_url"
        const val EXTRA_BRIDGE_TOKEN = "bridge_token"
        const val EXTRA_DEVICE_ID = "device_id"
    }

    private var bridgeUrl: String = "wss://your-rupak-host/bridge"
    private var bridgeToken: String = ""
    private var deviceId: String = "android_${Build.MODEL.replace(" ", "_").lowercase()}"

    override fun onCreate() {
        super.onCreate()
        commandRouter = CommandRouter(applicationContext)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        bridgeUrl = intent?.getStringExtra(EXTRA_BRIDGE_URL) ?: bridgeUrl
        bridgeToken = intent?.getStringExtra(EXTRA_BRIDGE_TOKEN) ?: bridgeToken
        deviceId = intent?.getStringExtra(EXTRA_DEVICE_ID) ?: deviceId

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("RUPAK Device Bridge Active")
            .setContentText("Connected to RUPAK Operating Core")
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setOngoing(true)
            .build()

        startForeground(1001, notification)
        connectBridge()
        return START_STICKY
    }

    private fun connectBridge() {
        val request = Request.Builder()
            .url(bridgeUrl)
            .addHeader("Authorization", "Bearer $bridgeToken")
            .build()

        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(ws: WebSocket, response: Response) {
                val registerPayload = JSONObject().apply {
                    put("deviceId", deviceId)
                    put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL}")
                    put("os", "android")
                    put("osVersion", "Android ${Build.VERSION.RELEASE}")
                    put("agentVersion", "1.0.0")
                    put("batteryLevel", getBatteryPercent())
                    put("capabilities", JSONArray(listOf(
                        "open_app", "device_setting", "media_control",
                        "screen_capture", "system_info", "phone_call",
                        "send_sms_or_message", "ui_automation"
                    )))
                }
                ws.send(JSONObject().apply {
                    put("type", "bridge:register")
                    put("payload", registerPayload)
                }.toString())

                heartbeatTask?.cancel(false)
                heartbeatTask = scheduler.scheduleAtFixedRate({
                    val hb = JSONObject().apply {
                        put("type", "bridge:heartbeat")
                        put("payload", JSONObject().apply {
                            put("deviceId", deviceId)
                            put("timestamp", System.currentTimeMillis())
                            put("batteryLevel", getBatteryPercent())
                        })
                    }
                    ws.send(hb.toString())
                }, 15, 15, TimeUnit.SECONDS)
            }

            override fun onMessage(ws: WebSocket, text: String) {
                val msg = JSONObject(text)
                if (msg.optString("type") == "bridge:execute") {
                    val payload = msg.getJSONObject("payload")
                    val commandId = payload.getString("commandId")
                    val command = payload.getString("command")
                    val args = payload.optJSONObject("args") ?: JSONObject()

                    val result = commandRouter.execute(command, args)
                    ws.send(JSONObject().apply {
                        put("type", "bridge:command_result")
                        put("payload", result.put("commandId", commandId))
                    }.toString())
                }
            }

            override fun onClosed(ws: WebSocket, code: Int, reason: String) {
                heartbeatTask?.cancel(false)
                scheduler.schedule({ connectBridge() }, 4, TimeUnit.SECONDS)
            }

            override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                heartbeatTask?.cancel(false)
                scheduler.schedule({ connectBridge() }, 5, TimeUnit.SECONDS)
            }
        })
    }

    private fun getBatteryPercent(): Int {
        val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        return bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "RUPAK Device Bridge",
                NotificationManager.IMPORTANCE_LOW
            )
            val mgr = getSystemService(NotificationManager::class.java)
            mgr.createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        heartbeatTask?.cancel(false)
        webSocket?.close(1000, "Service stopped")
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
