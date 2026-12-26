package com.navsound.studio.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.widget.RemoteViews;

import androidx.annotation.Nullable;

import com.navsound.studio.MainActivity;
import com.navsound.studio.MediaPlaybackService;
import com.navsound.studio.R;

import java.io.File;

/**
 * Home-screen media control widget for NavSound / Auralis Studio.
 * Displays cached album art, track title, artist, and Previous / Play-Pause / Next
 * controls wired to MediaPlaybackService.
 */
public class AuralisWidgetProvider extends AppWidgetProvider {

    private static final String PREFS_NAME = "auralis_widget_prefs";
    private static final String KEY_TITLE = "title";
    private static final String KEY_ARTIST = "artist";
    private static final String KEY_COVER_PATH = "cover_path";
    private static final String KEY_IS_PLAYING = "is_playing";

    private static final int WIDGET_ART_MAX_PX = 160;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String title = prefs.getString(KEY_TITLE, "NavSound Studio");
        String artist = prefs.getString(KEY_ARTIST, "Ready to play");
        String coverPath = prefs.getString(KEY_COVER_PATH, null);
        boolean isPlaying = prefs.getBoolean(KEY_IS_PLAYING, false);

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = buildRemoteViews(context, title, artist, coverPath, isPlaying);
            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    public static void updateAll(
            Context context,
            String title,
            String artist,
            @Nullable String coverPath,
            boolean isPlaying
    ) {
        String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "NavSound Studio";
        String safeArtist = (artist != null && !artist.trim().isEmpty()) ? artist.trim() : "Unknown Artist";
        String safeCover = (coverPath != null && !coverPath.trim().isEmpty()) ? coverPath.trim() : null;

        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_TITLE, safeTitle)
                .putString(KEY_ARTIST, safeArtist)
                .putString(KEY_COVER_PATH, safeCover)
                .putBoolean(KEY_IS_PLAYING, isPlaying)
                .apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) {
            return;
        }
        ComponentName componentName = new ComponentName(context, AuralisWidgetProvider.class);
        int[] widgetIds = manager.getAppWidgetIds(componentName);
        if (widgetIds == null || widgetIds.length == 0) {
            return;
        }

        RemoteViews views = buildRemoteViews(context, safeTitle, safeArtist, safeCover, isPlaying);
        manager.updateAppWidget(widgetIds, views);
    }

    private static RemoteViews buildRemoteViews(
            Context context,
            String title,
            String artist,
            @Nullable String coverPath,
            boolean isPlaying
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_auralis);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_artist, artist);
        views.setImageViewResource(
                R.id.widget_btn_play_pause,
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play
        );

        Bitmap cover = decodeScaledCover(coverPath, WIDGET_ART_MAX_PX);
        if (cover != null) {
            views.setImageViewBitmap(R.id.widget_cover, cover);
        } else {
            views.setImageViewResource(R.id.widget_cover, R.drawable.ic_stat_music);
        }

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent launchPendingIntent = PendingIntent.getActivity(
                context,
                200,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_cover, launchPendingIntent);
        views.setOnClickPendingIntent(R.id.widget_info_container, launchPendingIntent);

        views.setOnClickPendingIntent(
                R.id.widget_btn_prev,
                buildServiceIntent(context, MediaPlaybackService.ACTION_PREV, 201)
        );
        views.setOnClickPendingIntent(
                R.id.widget_btn_play_pause,
                buildServiceIntent(
                        context,
                        isPlaying ? MediaPlaybackService.ACTION_PAUSE : MediaPlaybackService.ACTION_PLAY,
                        202
                )
        );
        views.setOnClickPendingIntent(
                R.id.widget_btn_next,
                buildServiceIntent(context, MediaPlaybackService.ACTION_NEXT, 203)
        );

        return views;
    }

    private static PendingIntent buildServiceIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MediaPlaybackService.class);
        intent.setAction(action);
        return PendingIntent.getService(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    @Nullable
    private static Bitmap decodeScaledCover(@Nullable String coverPath, int maxDim) {
        if (coverPath == null || coverPath.isEmpty()) {
            return null;
        }
        File file = new File(coverPath);
        if (!file.exists() || !file.isFile() || file.length() == 0) {
            return null;
        }
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                return null;
            }

            int sampleSize = 1;
            while ((bounds.outWidth / sampleSize) > maxDim * 2
                    || (bounds.outHeight / sampleSize) > maxDim * 2) {
                sampleSize *= 2;
            }

            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize;
            Bitmap decoded = BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
            if (decoded == null) {
                return null;
            }

            int largest = Math.max(decoded.getWidth(), decoded.getHeight());
            if (largest <= maxDim || largest <= 0) {
                return decoded;
            }
            float scale = (float) maxDim / (float) largest;
            int w = Math.max(1, Math.round(decoded.getWidth() * scale));
            int h = Math.max(1, Math.round(decoded.getHeight() * scale));
            Bitmap scaled = Bitmap.createScaledBitmap(decoded, w, h, true);
            if (scaled != decoded && !decoded.isRecycled()) {
                decoded.recycle();
            }
            return scaled;
        } catch (OutOfMemoryError | Exception ignored) {
            return null;
        }
    }
}
