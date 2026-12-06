package ca.ahmadiyya.baitulghaffar.prayerboard.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import ca.ahmadiyya.baitulghaffar.prayerboard.alarms.AlarmScheduler;

/**
 * Refreshes the widget on a 30-minute cadence and re-arms everything after
 * a reboot (widget refresh + native prayer alarms).
 */
public class WidgetUpdateReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            PrayerBoardWidget.armRefreshAlarm(context);
            AlarmScheduler.rescheduleAll(context);
        }
        PrayerBoardWidget.updateAllWidgets(context);
    }

    public static void scheduleRefresh(Context context) {
        PrayerBoardWidget.armRefreshAlarm(context);
    }

    public static void cancelRefresh(Context context) {
        android.app.AlarmManager am =
                (android.app.AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(PrayerBoardWidget.refreshPendingIntent(context));
    }
}
