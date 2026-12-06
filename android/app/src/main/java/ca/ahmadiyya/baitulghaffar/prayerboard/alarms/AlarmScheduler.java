package ca.ahmadiyya.baitulghaffar.prayerboard.alarms;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import ca.ahmadiyya.baitulghaffar.prayerboard.widget.PrayerTimes;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.List;

/**
 * Reliable prayer reminders via AlarmManager.
 *
 * How it works: for every enabled prayer, an alarm is set for
 * (prayer time − leadMinutes) on each of the next 7 days. Alarms use
 * setAlarmClock(), which fires even when the phone is locked, the app is
 * closed, or Doze is active — and needs no SCHEDULE_EXACT_ALARM permission
 * (setAlarmClock is exempt). The trade-off is an alarm-clock icon in the
 * status bar while a reminder is pending; that is the standard behaviour
 * for alarm-clock apps and is documented in docs/play-store/ALARMS.md.
 *
 * Settings source: SharedPreferences "prayer_alarms", written by the
 * Capacitor bridge (AlarmBridgePlugin.syncSettings) from the web app's
 * settings — master toggle, lead 20/15/10/5/0 min, per-prayer toggles.
 * Defaults match the web app (localStorage baitul_ghaffar_prayer_board_v1):
 * master on, lead 20, Fajr/Zuhr/'Asr/Maghrib/'Ishaa on, Tahajjud off.
 *
 * Re-scheduling: after every fired alarm (PrayerAlarmReceiver tops the
 * 7-day window back up), on BOOT_COMPLETED, and whenever the user changes
 * a setting in the web app (bridge call). If the user changes a toggle on
 * the web side, the bridge writes the new value and calls rescheduleAll()
 * immediately — the next alarm reflects it; alarms already fired are gone.
 *
 * NOT scheduled: Tahajjud (no fixed table time) and combined prayers
 * ('Asr combined with Zuhr, 'Ishaa combined with Maghrib) — those are
 * covered by the prayer they are combined with. Friday Zuhr is replaced
 * by Jumu'ah at 1:30 PM (same key family: the "zuhr" toggle controls it).
 */
public final class AlarmScheduler {

    public static final String PREFS = "prayer_alarms";
    public static final String ACTION_PRAYER_ALARM =
            "ca.ahmadiyya.baitulghaffar.prayerboard.action.PRAYER_ALARM";
    public static final String EXTRA_PRAYER_KEY = "prayerKey";
    public static final String EXTRA_PRAYER_LABEL = "prayerLabel";
    public static final String EXTRA_PRAYER_TIME = "prayerTime";
    public static final String EXTRA_LEAD_MINUTES = "leadMinutes";
    public static final int DAYS_AHEAD = 7;

    private AlarmScheduler() {}

    public static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static boolean masterEnabled(Context context) {
        return prefs(context).getBoolean("master", true);
    }

    public static int leadMinutes(Context context) {
        return prefs(context).getInt("leadMinutes", 20);
    }

    /** Web key "zuhr" also controls the Friday Jumu'ah alarm. */
    public static boolean prayerEnabled(Context context, String key) {
        String lookup = "jumuah".equals(key) ? "zuhr" : key;
        boolean def = !"tahajjud".equals(lookup);
        return prefs(context).getBoolean("enabled_" + lookup, def);
    }

    /** Cancel every pending prayer alarm, then schedule the next 7 days. */
    public static void rescheduleAll(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONObject timetable = PrayerTimes.loadTimetable(context);
        if (timetable == null) return;
        cancelAll(context, am);
        if (!masterEnabled(context)) return;
        int lead = leadMinutes(context);
        Calendar now = Calendar.getInstance();
        for (int dayOffset = 0; dayOffset < DAYS_AHEAD; dayOffset++) {
            Calendar day = (Calendar) now.clone();
            day.add(Calendar.DAY_OF_YEAR, dayOffset);
            // Ramadan 2027 (Feb 8–Mar 9): no Ramadan times exist yet, but
            // alarms are NOT skipped (Musty, 2026-12-05) — they keep firing
            // on the normal (Feb 5) times until a Ramadan timetable is
            // uploaded. Regular table resumes 2027-03-10.
            List<PrayerTimes.Event> events = PrayerTimes.eventsForDay(timetable, day);
            for (PrayerTimes.Event e : events) {
                if (!prayerEnabled(context, e.key)) continue;
                Calendar trigger = (Calendar) day.clone();
                trigger.set(Calendar.HOUR_OF_DAY, e.minutes / 60);
                trigger.set(Calendar.MINUTE, e.minutes % 60);
                trigger.set(Calendar.SECOND, 0);
                trigger.set(Calendar.MILLISECOND, 0);
                trigger.add(Calendar.MINUTE, -lead);
                if (trigger.getTimeInMillis() <= now.getTimeInMillis()) continue;
                scheduleOne(context, am, e, trigger.getTimeInMillis(), lead, dayOffset);
            }
        }
    }

    private static void scheduleOne(Context context, AlarmManager am,
                                    PrayerTimes.Event event, long triggerMillis,
                                    int lead, int dayOffset) {
        Intent intent = new Intent(context, PrayerAlarmReceiver.class);
        intent.setAction(ACTION_PRAYER_ALARM);
        intent.putExtra(EXTRA_PRAYER_KEY, event.key);
        intent.putExtra(EXTRA_PRAYER_LABEL, event.label);
        intent.putExtra(EXTRA_PRAYER_TIME, event.display);
        intent.putExtra(EXTRA_LEAD_MINUTES, lead);
        int requestCode = requestCodeFor(event.key, dayOffset);
        PendingIntent pi = PendingIntent.getBroadcast(context, requestCode, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager.AlarmClockInfo info =
                new AlarmManager.AlarmClockInfo(triggerMillis, pendingAppOpen(context));
        am.setAlarmClock(info, pi);
    }

    /** Tap on the alarm-clock icon opens the app. */
    private static PendingIntent pendingAppOpen(Context context) {
        Intent open = new Intent(context, ca.ahmadiyya.baitulghaffar.prayerboard.MainActivity.class);
        return PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancelAll(Context context, AlarmManager am) {
        String[] keys = {"fajr", "zuhr", "jumuah", "asr", "maghrib", "ishaa"};
        for (String key : keys) {
            for (int dayOffset = 0; dayOffset < DAYS_AHEAD; dayOffset++) {
                Intent intent = new Intent(context, PrayerAlarmReceiver.class);
                intent.setAction(ACTION_PRAYER_ALARM);
                PendingIntent pi = PendingIntent.getBroadcast(context,
                        requestCodeFor(key, dayOffset), intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.cancel(pi);
                pi.cancel();
            }
        }
    }

    private static int requestCodeFor(String key, int dayOffset) {
        int base;
        switch (key) {
            case "fajr": base = 100; break;
            case "zuhr": base = 200; break;
            case "jumuah": base = 250; break;
            case "asr": base = 300; break;
            case "maghrib": base = 400; break;
            case "ishaa": base = 500; break;
            default: base = 900; break;
        }
        return base + dayOffset;
    }
}
