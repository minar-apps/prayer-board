package ca.ahmadiyya.baitulghaffar.prayerboard.alarms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Fired by AlarmManager at (prayer time − lead). Posts the reminder
 * notification and starts the Azan foreground service. Then tops the
 * 7-day alarm window back up so the schedule never runs dry.
 */
public class PrayerAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !AlarmScheduler.ACTION_PRAYER_ALARM.equals(intent.getAction())) return;
        String key = intent.getStringExtra(AlarmScheduler.EXTRA_PRAYER_KEY);
        String label = intent.getStringExtra(AlarmScheduler.EXTRA_PRAYER_LABEL);
        String time = intent.getStringExtra(AlarmScheduler.EXTRA_PRAYER_TIME);
        int lead = intent.getIntExtra(AlarmScheduler.EXTRA_LEAD_MINUTES, 20);
        if (key == null) key = "fajr";
        if (label == null) label = key;
        if (time == null) time = "";

        NotificationHelper.createChannels(context);
        PrayerAlarmService.showReminderNotification(context, key, label, time, lead);

        Intent service = new Intent(context, PrayerAlarmService.class);
        service.putExtra(AlarmScheduler.EXTRA_PRAYER_KEY, key);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(service);
        } else {
            context.startService(service);
        }

        // Keep the 7-day window full.
        AlarmScheduler.rescheduleAll(context);
    }
}
