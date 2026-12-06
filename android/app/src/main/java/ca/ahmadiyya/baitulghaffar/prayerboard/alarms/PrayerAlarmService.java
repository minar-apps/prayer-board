package ca.ahmadiyya.baitulghaffar.prayerboard.alarms;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

import ca.ahmadiyya.baitulghaffar.prayerboard.MainActivity;
import ca.ahmadiyya.baitulghaffar.prayerboard.R;

/**
 * Foreground service that plays the Azan (res/raw/azan.mp3 — the same file
 * the web app plays from public/audio/azan.mp3) when a prayer reminder
 * fires, and owns the reminder notification with a Stop action.
 *
 * The service stops itself when the Azan finishes or when the user taps
 * Stop. Android 14+ needs FOREGROUND_SERVICE_MEDIA_PLAYBACK (declared in
 * the manifest); the notification must be shown within seconds of start.
 */
public class PrayerAlarmService extends Service {

    public static final String ACTION_STOP_AZAN =
            "ca.ahmadiyya.baitulghaffar.prayerboard.action.STOP_AZAN";
    private static final int NOTIFICATION_ID = 1001;

    private MediaPlayer player;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP_AZAN.equals(intent.getAction())) {
            stopAzan();
            return START_NOT_STICKY;
        }
        String key = intent != null
                ? intent.getStringExtra(AlarmScheduler.EXTRA_PRAYER_KEY) : "fajr";
        if (key == null) key = "fajr";
        Notification notification = buildNotification(this, key, null, null, 0);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        playAzan();
        return START_NOT_STICKY;
    }

    private void playAzan() {
        stopPlayer();
        try {
            player = MediaPlayer.create(this, R.raw.azan);
            if (player == null) {
                stopSelf();
                return;
            }
            player.setOnCompletionListener(mp -> stopAzan());
            player.setOnErrorListener((mp, what, extra) -> {
                stopAzan();
                return true;
            });
            player.start();
        } catch (Exception e) {
            stopAzan();
        }
    }

    private void stopAzan() {
        stopPlayer();
        stopForeground(true);
        stopSelf();
    }

    private void stopPlayer() {
        if (player != null) {
            try {
                if (player.isPlaying()) player.stop();
            } catch (Exception ignored) {
            }
            try {
                player.release();
            } catch (Exception ignored) {
            }
            player = null;
        }
    }

    @Override
    public void onDestroy() {
        stopPlayer();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** Reminder notification, also used as the foreground-service notification. */
    public static void showReminderNotification(Context context, String key,
                                                String label, String time, int lead) {
        Notification notification = buildNotification(context, key, label, time, lead);
        NotificationManager nm =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(NOTIFICATION_ID, notification);
    }

    private static Notification buildNotification(Context context, String key,
                                                  String label, String time, int lead) {
        String title;
        String text;
        if (label != null && time != null) {
            title = "\uD83D\uDD4C " + label + (lead > 0 ? " in " + lead + " min" : " now");
            text = label + " starts at " + time + " — Baitul Ghaffar";
        } else {
            title = "Prayer reminder";
            text = "Baitul Ghaffar Prayer Board";
        }
        Intent open = new Intent(context, MainActivity.class);
        PendingIntent openPi = PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(context, PrayerAlarmService.class);
        stop.setAction(ACTION_STOP_AZAN);
        PendingIntent stopPi = PendingIntent.getService(context, 0, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(context, NotificationHelper.channelIdFor(key))
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title)
                .setContentText(text)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(false)
                .setOngoing(true)
                .setContentIntent(openPi)
                .addAction(R.drawable.ic_notification, "Stop Azan", stopPi)
                .build();
    }
}
