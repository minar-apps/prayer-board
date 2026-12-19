package ca.ahmadiyya.baitulghaffar.prayerboard.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import ca.ahmadiyya.baitulghaffar.prayerboard.MainActivity;
import ca.ahmadiyya.baitulghaffar.prayerboard.R;

import java.util.Calendar;

/**
 * Upgraded 4x2 home-screen widget: header with date, optional Friday Jumu'ah
 * badge, Next prayer countdown pill, 5-column prayer strip with active/next
 * highlights, and Sunrise/Sunset footer — fed by the shared timetable.json.
 *
 * Refresh: updatePeriodMillis is 0 — the widget drives its own refresh with
 * an inexact-repeating AlarmManager alarm every 30 minutes
 * (WidgetUpdateReceiver), plus an update on every onUpdate/onReceive and
 * when the device boots. Tapping anywhere opens the app.
 */
public class PrayerBoardWidget extends AppWidgetProvider {

    public static final String ACTION_UPDATE_WIDGET =
            "ca.ahmadiyya.baitulghaffar.prayerboard.action.UPDATE_WIDGET";

    private static final int[] SLOT_CONTAINER_IDS = {
            R.id.slot_0, R.id.slot_1, R.id.slot_2, R.id.slot_3, R.id.slot_4
    };
    private static final int[] SLOT_LABEL_IDS = {
            R.id.slot_0_label, R.id.slot_1_label, R.id.slot_2_label, R.id.slot_3_label, R.id.slot_4_label
    };
    private static final int[] SLOT_TIME_IDS = {
            R.id.slot_0_time, R.id.slot_1_time, R.id.slot_2_time, R.id.slot_3_time, R.id.slot_4_time
    };

    private static final int COLOR_WHITE = Color.parseColor("#FFFFFF");
    private static final int COLOR_PRIMARY = Color.parseColor("#ECEFF4");
    private static final int COLOR_SECONDARY = Color.parseColor("#868F9E");
    private static final int COLOR_MUTED = Color.parseColor("#656E7D");
    private static final int COLOR_EMERALD_GLOW = Color.parseColor("#34D399");

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateAllWidgets(context);
        WidgetUpdateReceiver.scheduleRefresh(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_UPDATE_WIDGET.equals(intent != null ? intent.getAction() : null)
                || Intent.ACTION_TIME_CHANGED.equals(intent != null ? intent.getAction() : null)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(intent != null ? intent.getAction() : null)
                || Intent.ACTION_DATE_CHANGED.equals(intent != null ? intent.getAction() : null)) {
            updateAllWidgets(context);
        }
    }

    @Override
    public void onEnabled(Context context) {
        WidgetUpdateReceiver.scheduleRefresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        WidgetUpdateReceiver.cancelRefresh(context);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName widget = new ComponentName(context, PrayerBoardWidget.class);
        int[] ids = manager.getAppWidgetIds(widget);
        if (ids.length == 0) return;
        RemoteViews views = buildViews(context);
        for (int id : ids) {
            manager.updateAppWidget(id, views);
        }
    }

    private static RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_prayer_board);

        // Tap anywhere on the widget opens the app.
        Intent openApp = new Intent(context, MainActivity.class);
        PendingIntent pendingOpen = PendingIntent.getActivity(
                context, 0, openApp,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pendingOpen);

        PrayerTimes.WidgetSnapshot snap =
                PrayerTimes.computeWidgetSnapshot(context, Calendar.getInstance());
        if (snap == null || snap.nowNext == null || snap.nowNext.next == null) {
            views.setTextViewText(R.id.widget_title, "Baitul Islam · Vaughan");
            views.setTextViewText(R.id.widget_date, "Prayer times unavailable");
            views.setTextViewText(R.id.widget_countdown_badge, "Open app");
            views.setViewVisibility(R.id.widget_friday_badge, View.GONE);
            views.setTextViewText(R.id.widget_sun, "Open the app to reload the timetable.");
            views.setTextViewText(R.id.widget_now_footer, "");
            return views;
        }

        views.setTextViewText(R.id.widget_title, "Baitul Islam · Vaughan");
        views.setTextViewText(R.id.widget_date, snap.dateLabel);
        views.setViewVisibility(R.id.widget_friday_badge, snap.isFriday ? View.VISIBLE : View.GONE);

        String countdownText = "● " + snap.nowNext.next.label
                + " · " + PrayerTimes.formatCountdown(snap.nowNext.nextInMillis);
        views.setTextViewText(R.id.widget_countdown_badge, countdownText);

        for (int i = 0; i < Math.min(snap.slots.size(), SLOT_CONTAINER_IDS.length); i++) {
            PrayerTimes.DaySlot slot = snap.slots.get(i);
            int containerId = SLOT_CONTAINER_IDS[i];
            int labelId = SLOT_LABEL_IDS[i];
            int timeId = SLOT_TIME_IDS[i];

            String labelText = slot.isNow ? "● " + slot.label : slot.label;
            views.setTextViewText(labelId, labelText);
            views.setTextViewText(timeId, slot.shortTime);

            if (slot.isNext) {
                views.setInt(containerId, "setBackgroundResource", R.drawable.widget_slot_next);
                views.setTextColor(labelId, COLOR_WHITE);
                views.setTextColor(timeId, COLOR_WHITE);
            } else if (slot.isNow) {
                views.setInt(containerId, "setBackgroundResource", R.drawable.widget_slot_now);
                views.setTextColor(labelId, COLOR_EMERALD_GLOW);
                views.setTextColor(timeId, COLOR_PRIMARY);
            } else {
                views.setInt(containerId, "setBackgroundResource", R.drawable.widget_slot_normal);
                views.setTextColor(labelId, COLOR_SECONDARY);
                views.setTextColor(timeId, slot.isCombined ? COLOR_MUTED : COLOR_PRIMARY);
            }
            views.setTextViewTextSize(
                    timeId, TypedValue.COMPLEX_UNIT_SP, slot.isCombined ? 9.5f : 11.5f);
        }

        views.setTextViewText(R.id.widget_sun,
                "Sunrise " + snap.sunrise + "  ·  Sunset " + snap.sunset);
        String nowName = snap.nowNext.now != null ? snap.nowNext.now.label : "—";
        views.setTextViewText(R.id.widget_now_footer, "● Now: " + nowName);

        return views;
    }

    /** Used by WidgetUpdateReceiver to re-arm the refresh alarm. */
    static PendingIntent refreshPendingIntent(Context context) {
        Intent intent = new Intent(context, WidgetUpdateReceiver.class);
        intent.setAction(ACTION_UPDATE_WIDGET);
        return PendingIntent.getBroadcast(context, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void armRefreshAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME,
                SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_HALF_HOUR,
                AlarmManager.INTERVAL_HALF_HOUR,
                refreshPendingIntent(context));
    }
}
