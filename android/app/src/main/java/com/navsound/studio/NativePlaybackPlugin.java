package com.navsound.studio;

import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.ref.WeakReference;

/**
 * Bridge plugin matching src/native/playbackBridge.ts ('PlaybackBridge').
 * Drives MediaPlaybackService for foreground notification & MediaSessionCompat
 * controls, and emits 'mediaAction' events back to JavaScript.
 */
@CapacitorPlugin(name = "PlaybackBridge")
public class NativePlaybackPlugin extends Plugin {

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static volatile WeakReference<NativePlaybackPlugin> instanceRef = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        instanceRef = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        NativePlaybackPlugin current = instanceRef.get();
        if (current == this) {
            instanceRef = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void updateState(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        String title = call.getString("title", "NavSound Studio");
        String artist = call.getString("artist", "Unknown Artist");
        String album = call.getString("album", "");
        String coverPath = call.getString("coverPath", null);
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
        double positionSec = getDoubleSafe(call, "positionSec", 0.0);
        double durationSec = getDoubleSafe(call, "durationSec", 0.0);

        if (!isPlaying && !MediaPlaybackService.isRunning()) {
            call.resolve();
            return;
        }

        Intent intent = new Intent(context, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE_STATE);
        intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
        intent.putExtra(MediaPlaybackService.EXTRA_ARTIST, artist);
        intent.putExtra(MediaPlaybackService.EXTRA_ALBUM, album);
        intent.putExtra(MediaPlaybackService.EXTRA_COVER_PATH, coverPath);
        intent.putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);
        intent.putExtra(MediaPlaybackService.EXTRA_POSITION_SEC, positionSec);
        intent.putExtra(MediaPlaybackService.EXTRA_DURATION_SEC, durationSec);

        try {
            if (isPlaying) {
                ContextCompat.startForegroundService(context, intent);
            } else {
                context.startService(intent);
            }
        } catch (IllegalStateException ex) {
            // Fallback for background service start restrictions on newer Android versions.
            if (isPlaying) {
                call.reject("Unable to start playback service: " + ex.getMessage(), ex);
                return;
            }
        }

        call.resolve();
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            Intent intent = new Intent(context, MediaPlaybackService.class);
            context.stopService(intent);
        }
        call.resolve();
    }

    public static void emitMediaAction(@NonNull String action, @Nullable Double positionSec) {
        Runnable dispatch = () -> {
            NativePlaybackPlugin plugin = instanceRef.get();
            if (plugin == null) {
                return;
            }
            JSObject payload = new JSObject();
            payload.put("action", action);
            if (positionSec != null) {
                payload.put("positionSec", positionSec);
            }
            plugin.notifyListeners("mediaAction", payload);
        };

        if (Looper.myLooper() == Looper.getMainLooper()) {
            dispatch.run();
        } else {
            MAIN_HANDLER.post(dispatch);
        }
    }

    private static double getDoubleSafe(PluginCall call, String key, double fallback) {
        Double val = call.getDouble(key);
        if (val != null && !Double.isNaN(val) && !Double.isInfinite(val)) {
            return val;
        }
        return fallback;
    }
}
