package ca.ahmadiyya.baitulghaffar.prayerboard.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import ca.ahmadiyya.baitulghaffar.prayerboard.alarms.AlarmScheduler;

/**
 * Minimal exported receiver dedicated exclusively to system BOOT_COMPLETED
 * broadcasts. Re-arms widget refresh alarms and native prayer reminders after
 * a device reboot without exposing any custom actions.
 */
public class BootCompletedReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            return;
        }
        PrayerBoardWidget.armRefreshAlarm(context);
        AlarmScheduler.rescheduleAll(context);
        PrayerBoardWidget.updateAllWidgets(context);
    }
}
