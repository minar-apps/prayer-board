package ca.ahmadiyya.baitulghaffar.prayerboard.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.widget.RemoteViews;

import ca.ahmadiyya.baitulghaffar.prayerboard.MainActivity;
import ca.ahmadiyya.baitulghaffar.prayerboard.R;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

/**
 * Home-screen widget: Now / Next prayer + countdown, fed by the shared
 * timetable.json (same official Tarbiyat table as the web board).
 *
 * Refresh: updatePeriodMillis is 0 — the widget drives its own refresh with
 * an inexact-repeating AlarmManager alarm every 30 minutes
 * (WidgetUpdateReceiver), plus an update on every onUpdate/onReceive and
 * when the device boots. The countdown text is minute-granular, so a
 * 30-minute refresh cadence is enough; tapping the widget opens the app
 * for live seconds.
 */
public class PrayerBoardWidget extends AppWidgetProvider {

    public static final String ACTION_UPDATE_WIDGET =
            "ca.ahmadiyya.baitulghaffar.prayerboard.action.UPDATE_WIDGET";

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

        // Ramadan 2027 (Feb 8–Mar 9): no Ramadan times exist yet, but the
        // widget is NOT replaced by a notice (Musty, 2026-12-05) — it keeps
        // showing Now/Next on the normal (Feb 5) times until a Ramadan
        // timetable is uploaded. The small notice lives in the app only.
        PrayerTimes.NowNext nowNext = PrayerTimes.computeNowNext(context, Calendar.getInstance());
        if (nowNext == null || nowNext.next == null) {
            views.setTextViewText(R.id.widget_now, "Baitul Ghaffar");
            views.setTextViewText(R.id.widget_next, "Prayer times unavailable");
            views.setTextViewText(R.id.widget_countdown, "Open the app to reload the timetable.");
            return views;
        }

        String nowLabel = nowNext.now != null ? nowNext.now.label + " " + nowNext.now.display : "—";
        views.setTextViewText(R.id.widget_now, "Now: " + nowLabel);
        views.setTextViewText(R.id.widget_next,
                "Next: " + nowNext.next.label + " · " + nowNext.next.display);
        views.setTextViewText(R.id.widget_countdown, PrayerTimes.formatCountdown(nowNext.nextInMillis));

        String updated = new SimpleDateFormat("h:mm a", Locale.getDefault())
                .format(Calendar.getInstance().getTime());
        views.setTextViewText(R.id.widget_updated, "Baitul Ghaffar · updated " + updated);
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
