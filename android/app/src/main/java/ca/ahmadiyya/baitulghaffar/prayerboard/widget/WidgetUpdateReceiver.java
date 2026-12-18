package ca.ahmadiyya.baitulghaffar.prayerboard.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Internal (non-exported) receiver that refreshes the home-screen widget on a
 * 30-minute cadence via AlarmManager PendingIntent.
 */
public class WidgetUpdateReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !PrayerBoardWidget.ACTION_UPDATE_WIDGET.equals(intent.getAction())) {
            return;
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
