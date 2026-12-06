package ca.ahmadiyya.baitulghaffar.prayerboard.bridge;

import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import ca.ahmadiyya.baitulghaffar.prayerboard.alarms.AlarmScheduler;

import org.json.JSONObject;

import java.util.Iterator;

/**
 * Capacitor bridge: carries the web app's Azan/alarm settings into native
 * storage so the native AlarmManager reminders follow the same toggles.
 *
 * Web side (see docs/play-store/WEB_BRIDGE_PATCH_SPEC.md — a patch spec for
 * the coordinator, NOT applied here): after loadState()/saveState(), the web
 * app calls
 *
 *   Capacitor.Plugins.AlarmBridge.syncSettings({
 *     master: appState.masterAlarm,
 *     leadMinutes: appState.leadMinutes,
 *     enabled: appState.alarmEnabled   // {fajr, zuhr, asr, maghrib, ishaa, tahajjud}
 *   })
 *
 * and on first run (or whenever the app opens) calls getSettings() to pick
 * up changes made natively. Until the web patch lands, the native alarms
 * run on the defaults (master on, lead 20, all five prayers on, Tahajjud
 * off) — the same defaults as the web app.
 *
 * Behaviour when the user changes a toggle on the web side: syncSettings
 * writes SharedPreferences "prayer_alarms" and calls
 * AlarmScheduler.rescheduleAll() immediately, so the next alarm reflects
 * the new setting. Alarms already fired are gone; pending alarms for a
 * prayer just switched off are cancelled.
 */
@CapacitorPlugin(name = "AlarmBridge")
public class AlarmBridgePlugin extends Plugin {

    @PluginMethod
    public void syncSettings(PluginCall call) {
        try {
            SharedPreferences prefs = AlarmScheduler.prefs(getContext());
            SharedPreferences.Editor editor = prefs.edit();
            JSObject data = call.getData();
            if (data.has("master")) {
                editor.putBoolean("master", call.getBoolean("master", true));
            }
            if (data.has("leadMinutes")) {
                int lead = call.getInt("leadMinutes", 20);
                if (lead == 20 || lead == 15 || lead == 10 || lead == 5 || lead == 0) {
                    editor.putInt("leadMinutes", lead);
                }
            }
            JSObject enabled = call.getObject("enabled");
            if (enabled != null) {
                JSONObject json = enabled;
                Iterator<String> keys = json.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    editor.putBoolean("enabled_" + key, json.optBoolean(key, true));
                }
            }
            editor.apply();
            AlarmScheduler.rescheduleAll(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to sync alarm settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getSettings(PluginCall call) {
        SharedPreferences prefs = AlarmScheduler.prefs(getContext());
        JSObject out = new JSObject();
        out.put("master", prefs.getBoolean("master", true));
        out.put("leadMinutes", prefs.getInt("leadMinutes", 20));
        JSObject enabled = new JSObject();
        for (String key : new String[]{"fajr", "zuhr", "asr", "maghrib", "ishaa", "tahajjud"}) {
            enabled.put(key, prefs.getBoolean("enabled_" + key, !"tahajjud".equals(key)));
        }
        out.put("enabled", enabled);
        call.resolve(out);
    }
}
