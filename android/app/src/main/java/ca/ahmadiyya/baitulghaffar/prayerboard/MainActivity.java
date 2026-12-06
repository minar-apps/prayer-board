package ca.ahmadiyya.baitulghaffar.prayerboard;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

import ca.ahmadiyya.baitulghaffar.prayerboard.alarms.AlarmScheduler;
import ca.ahmadiyya.baitulghaffar.prayerboard.alarms.NotificationHelper;
import ca.ahmadiyya.baitulghaffar.prayerboard.bridge.AlarmBridgePlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Web -> native alarm settings bridge (see AlarmBridgePlugin).
        registerPlugin(AlarmBridgePlugin.class);
        // Notification channels (one per prayer) + schedule native reminders
        // from the bundled timetable. Runs on defaults until the web app
        // calls AlarmBridge.syncSettings() with the user's real settings.
        NotificationHelper.createChannels(this);
        AlarmScheduler.rescheduleAll(this);
    }
}
