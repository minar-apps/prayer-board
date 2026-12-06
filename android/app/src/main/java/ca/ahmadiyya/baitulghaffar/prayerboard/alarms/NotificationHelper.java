package ca.ahmadiyya.baitulghaffar.prayerboard.alarms;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

/**
 * Notification channels — one per prayer, so the user can silence or
 * prioritise individual prayers in Android Settings, mirroring the web
 * app's per-prayer toggles (Settings > Azan & alarms). A general channel
 * covers service/status notices. Channel sound is off: the Azan audio is
 * played by PrayerAlarmService, not by the channel, so it never doubles.
 */
public final class NotificationHelper {

    public static final String CHANNEL_GENERAL = "prayer_general";
    private static final String[] PRAYER_KEYS = {"fajr", "zuhr", "jumuah", "asr", "maghrib", "ishaa"};
    private static final String[] PRAYER_NAMES = {"Fajr", "Zuhr", "Jumu'ah", "'Asr", "Maghrib", "'Ishaa'"};

    private NotificationHelper() {}

    public static String channelIdFor(String prayerKey) {
        return "prayer_" + prayerKey;
    }

    public static void createChannels(Context context) {
        NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel general = new NotificationChannel(
                CHANNEL_GENERAL, "Prayer Board", NotificationManager.IMPORTANCE_LOW);
        general.setDescription("Prayer Board status notices");
        general.setSound(null, null);
        nm.createNotificationChannel(general);
        for (int i = 0; i < PRAYER_KEYS.length; i++) {
            NotificationChannel ch = new NotificationChannel(
                    channelIdFor(PRAYER_KEYS[i]),
                    PRAYER_NAMES[i] + " reminders",
                    NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Azan reminder for " + PRAYER_NAMES[i]);
            ch.setSound(null, null); // Azan is played by PrayerAlarmService
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{200, 100, 200});
            nm.createNotificationChannel(ch);
        }
    }
}
