package com.navsound.studio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.bluetooth.BluetoothHeadset;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import com.navsound.studio.widget.AuralisWidgetProvider;

import java.io.File;

/**
 * Foreground media playback service compliant with Android 14–17 (targetSdk 37).
 * Manages MediaSessionCompat, MediaStyle notification controls, audio focus,
 * partial wake lock (only while playing), and AudioDeviceReceiver.
 */
public class MediaPlaybackService extends Service {

    public static final String CHANNEL_ID = "navsound_playback_channel";
    public static final int NOTIF_ID = 1001;

    public static final String ACTION_UPDATE_STATE = "com.navsound.studio.action.UPDATE_STATE";
    public static final String ACTION_PLAY = "com.navsound.studio.action.PLAY";
    public static final String ACTION_PAUSE = "com.navsound.studio.action.PAUSE";
    public static final String ACTION_NEXT = "com.navsound.studio.action.NEXT";
    public static final String ACTION_PREV = "com.navsound.studio.action.PREV";
    public static final String ACTION_SEEK_FORWARD = "com.navsound.studio.action.SEEK_FORWARD";
    public static final String ACTION_SEEK_BACKWARD = "com.navsound.studio.action.SEEK_BACKWARD";
    public static final String ACTION_STOP = "com.navsound.studio.action.STOP";

    private static final String CUSTOM_ACTION_SEEK_BACK = "com.navsound.studio.custom.SEEK_BACK_10";
    private static final String CUSTOM_ACTION_SEEK_FWD = "com.navsound.studio.custom.SEEK_FWD_10";

    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_ARTIST = "extra_artist";
    public static final String EXTRA_ALBUM = "extra_album";
    public static final String EXTRA_COVER_PATH = "extra_cover_path";
    public static final String EXTRA_IS_PLAYING = "extra_is_playing";
    public static final String EXTRA_POSITION_SEC = "extra_position_sec";
    public static final String EXTRA_DURATION_SEC = "extra_duration_sec";

    private static final long WAKE_LOCK_TIMEOUT_MS = 6L * 60L * 60L * 1000L; // 6 hours max

    private static volatile boolean sRunning = false;

    private MediaSessionCompat mediaSession;
    private NotificationManager notificationManager;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private PowerManager.WakeLock wakeLock;
    private AudioDeviceReceiver audioDeviceReceiver;
    private boolean receiverRegistered = false;
    private boolean hasAudioFocus = false;
    private boolean isInForeground = false;

    private String currentTitle = "NavSound Studio";
    private String currentArtist = "Unknown Artist";
    private String currentAlbum = "";
    private String currentCoverPath = null;
    private Bitmap cachedCoverBitmap = null;
    private boolean isPlaying = false;
    private double positionSec = 0.0;
    private double durationSec = 0.0;

    public static boolean isRunning() {
        return sRunning;
    }

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS
                || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            releaseWakeLock();
            if (isPlaying) {
                NativePlaybackPlugin.emitMediaAction("pause", null);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        sRunning = true;

        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (powerManager != null) {
            wakeLock = powerManager.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "NavSound::PlaybackWakeLock"
            );
            wakeLock.setReferenceCounted(false);
        }

        createNotificationChannel();
        initMediaSession();
        registerAudioDeviceReceiver();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        switch (action) {
            case ACTION_UPDATE_STATE:
                handleUpdateState(intent);
                break;

            case ACTION_PLAY:
                NativePlaybackPlugin.emitMediaAction("play", null);
                break;

            case ACTION_PAUSE:
                NativePlaybackPlugin.emitMediaAction("pause", null);
                break;

            case ACTION_NEXT:
                NativePlaybackPlugin.emitMediaAction("next", null);
                break;

            case ACTION_PREV:
                NativePlaybackPlugin.emitMediaAction("prev", null);
                break;

            case ACTION_SEEK_FORWARD:
                NativePlaybackPlugin.emitMediaAction("seekforward", null);
                break;

            case ACTION_SEEK_BACKWARD:
                NativePlaybackPlugin.emitMediaAction("seekbackward", null);
                break;

            case ACTION_STOP:
                handleStop();
                break;

            default:
                break;
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        if (!isPlaying) {
            handleStop();
        }
    }

    @Override
    public void onDestroy() {
        sRunning = false;
        releaseWakeLock();
        abandonAudioFocus();
        unregisterAudioDeviceReceiver();

        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }

        if (cachedCoverBitmap != null && !cachedCoverBitmap.isRecycled()) {
            cachedCoverBitmap.recycle();
            cachedCoverBitmap = null;
        }

        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void handleUpdateState(Intent intent) {
        String title = intent.getStringExtra(EXTRA_TITLE);
        String artist = intent.getStringExtra(EXTRA_ARTIST);
        String album = intent.getStringExtra(EXTRA_ALBUM);
        String coverPath = intent.getStringExtra(EXTRA_COVER_PATH);
        boolean nextPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);
        double nextPosition = intent.getDoubleExtra(EXTRA_POSITION_SEC, positionSec);
        double nextDuration = intent.getDoubleExtra(EXTRA_DURATION_SEC, durationSec);

        if (title != null && !title.isEmpty()) {
            currentTitle = title;
        }
        currentArtist = artist != null ? artist : "Unknown Artist";
        currentAlbum = album != null ? album : "";
        positionSec = Math.max(0.0, nextPosition);
        durationSec = Math.max(0.0, nextDuration);
        updateCoverBitmapIfChanged(coverPath);

        boolean wasPlaying = isPlaying;
        isPlaying = nextPlaying;

        if (isPlaying && !wasPlaying) {
            requestAudioFocus();
            acquireWakeLock();
        } else if (!isPlaying && wasPlaying) {
            releaseWakeLock();
            abandonAudioFocus();
        }

        updateMediaSession();
        Notification notification = buildNotification();

        if (isPlaying) {
            promoteToForeground(notification);
        } else if (isInForeground) {
            stopForeground(STOP_FOREGROUND_DETACH);
            isInForeground = false;
            if (notificationManager != null) {
                notificationManager.notify(NOTIF_ID, notification);
            }
        } else if (notificationManager != null) {
            notificationManager.notify(NOTIF_ID, notification);
        }

        AuralisWidgetProvider.updateAll(this, currentTitle, currentArtist, currentCoverPath, isPlaying);
    }

    private void handleStop() {
        isPlaying = false;
        releaseWakeLock();
        abandonAudioFocus();
        AuralisWidgetProvider.updateAll(this, currentTitle, currentArtist, currentCoverPath, false);
        if (isInForeground) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            isInForeground = false;
        } else if (notificationManager != null) {
            notificationManager.cancel(NOTIF_ID);
        }
        stopSelf();
    }

    private void promoteToForeground(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIF_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            );
        } else {
            startForeground(NOTIF_ID, notification);
        }
        isInForeground = true;
    }

    private void createNotificationChannel() {
        if (notificationManager == null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Playback Controls",
                NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("NavSound Studio media playback controls");
        channel.setShowBadge(false);
        channel.setSound(null, null);
        channel.enableVibration(false);
        notificationManager.createNotificationChannel(channel);
    }

    private void initMediaSession() {
        mediaSession = new MediaSessionCompat(this, "NavSoundMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                NativePlaybackPlugin.emitMediaAction("play", null);
            }

            @Override
            public void onPause() {
                NativePlaybackPlugin.emitMediaAction("pause", null);
            }

            @Override
            public void onSkipToNext() {
                NativePlaybackPlugin.emitMediaAction("next", null);
            }

            @Override
            public void onSkipToPrevious() {
                NativePlaybackPlugin.emitMediaAction("prev", null);
            }

            @Override
            public void onSeekTo(long posMs) {
                NativePlaybackPlugin.emitMediaAction("seekto", Math.max(0.0, posMs / 1000.0));
            }

            @Override
            public void onFastForward() {
                NativePlaybackPlugin.emitMediaAction("seekforward", null);
            }

            @Override
            public void onRewind() {
                NativePlaybackPlugin.emitMediaAction("seekbackward", null);
            }

            @Override
            public void onCustomAction(String action, Bundle extras) {
                if (CUSTOM_ACTION_SEEK_BACK.equals(action)) {
                    NativePlaybackPlugin.emitMediaAction("seekbackward", null);
                } else if (CUSTOM_ACTION_SEEK_FWD.equals(action)) {
                    NativePlaybackPlugin.emitMediaAction("seekforward", null);
                }
            }

            @Override
            public void onStop() {
                NativePlaybackPlugin.emitMediaAction("pause", null);
                handleStop();
            }
        });
        mediaSession.setActive(true);
    }

    private void updateMediaSession() {
        if (mediaSession == null) {
            return;
        }

        long posMs = Math.round(positionSec * 1000.0);
        long durMs = Math.round(durationSec * 1000.0);

        MediaMetadataCompat.Builder metaBuilder = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentAlbum)
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durMs);

        if (cachedCoverBitmap != null && !cachedCoverBitmap.isRecycled()) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, cachedCoverBitmap);
        }

        mediaSession.setMetadata(metaBuilder.build());

        long supportedActions = PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_SEEK_TO
                | PlaybackStateCompat.ACTION_FAST_FORWARD
                | PlaybackStateCompat.ACTION_REWIND
                | PlaybackStateCompat.ACTION_STOP;

        int state = isPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
        float speed = isPlaying ? 1.0f : 0.0f;

        PlaybackStateCompat playbackState = new PlaybackStateCompat.Builder()
                .setActions(supportedActions)
                .setState(state, posMs, speed)
                .addCustomAction(
                        CUSTOM_ACTION_SEEK_BACK,
                        "Seek -10s",
                        android.R.drawable.ic_media_rew
                )
                .addCustomAction(
                        CUSTOM_ACTION_SEEK_FWD,
                        "Seek +10s",
                        android.R.drawable.ic_media_ff
                )
                .build();

        mediaSession.setPlaybackState(playbackState);
    }

    private Notification buildNotification() {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent deleteIntent = buildActionIntent(ACTION_STOP, 100);

        PendingIntent prevIntent = buildActionIntent(ACTION_PREV, 1);
        PendingIntent playPauseIntent = buildActionIntent(isPlaying ? ACTION_PAUSE : ACTION_PLAY, 2);
        PendingIntent nextIntent = buildActionIntent(ACTION_NEXT, 3);
        PendingIntent seekBackIntent = buildActionIntent(ACTION_SEEK_BACKWARD, 4);
        PendingIntent seekFwdIntent = buildActionIntent(ACTION_SEEK_FORWARD, 5);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_music)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setSubText(currentAlbum.isEmpty() ? null : currentAlbum)
                .setContentIntent(contentIntent)
                .setDeleteIntent(deleteIntent)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(isPlaying)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .addAction(android.R.drawable.ic_media_previous, "Previous", prevIntent)
                .addAction(
                        isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        isPlaying ? "Pause" : "Play",
                        playPauseIntent
                )
                .addAction(android.R.drawable.ic_media_next, "Next", nextIntent)
                .addAction(android.R.drawable.ic_media_rew, "-10s", seekBackIntent)
                .addAction(android.R.drawable.ic_media_ff, "+10s", seekFwdIntent)
                .setStyle(new MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        if (cachedCoverBitmap != null && !cachedCoverBitmap.isRecycled()) {
            builder.setLargeIcon(cachedCoverBitmap);
        }

        return builder.build();
    }

    private PendingIntent buildActionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        return PendingIntent.getService(
                this,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void updateCoverBitmapIfChanged(@Nullable String coverPath) {
        String normalized = (coverPath != null && !coverPath.trim().isEmpty()) ? coverPath.trim() : null;
        if (normalized == null && currentCoverPath == null) {
            return;
        }
        if (normalized != null && normalized.equals(currentCoverPath)) {
            return;
        }

        if (cachedCoverBitmap != null && !cachedCoverBitmap.isRecycled()) {
            cachedCoverBitmap.recycle();
        }
        cachedCoverBitmap = null;
        currentCoverPath = normalized;

        if (normalized == null) {
            return;
        }

        File file = new File(normalized);
        if (file.exists() && file.isFile() && file.length() > 0) {
            try {
                cachedCoverBitmap = BitmapFactory.decodeFile(file.getAbsolutePath());
            } catch (OutOfMemoryError | Exception ignored) {
                cachedCoverBitmap = null;
            }
        }
    }

    private void requestAudioFocus() {
        if (audioManager == null || hasAudioFocus) {
            return;
        }
        AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build();

        audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setAcceptsDelayedFocusGain(false)
                .setOnAudioFocusChangeListener(focusChangeListener)
                .build();

        int result = audioManager.requestAudioFocus(audioFocusRequest);
        hasAudioFocus = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
    }

    private void abandonAudioFocus() {
        if (audioManager != null && audioFocusRequest != null) {
            audioManager.abandonAudioFocusRequest(audioFocusRequest);
        }
        hasAudioFocus = false;
    }

    private void acquireWakeLock() {
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
    }

    private void registerAudioDeviceReceiver() {
        if (receiverRegistered) {
            return;
        }
        audioDeviceReceiver = new AudioDeviceReceiver();
        IntentFilter filter = new IntentFilter();
        filter.addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        filter.addAction(Intent.ACTION_HEADSET_PLUG);
        filter.addAction(BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED);

        ContextCompat.registerReceiver(
                this,
                audioDeviceReceiver,
                filter,
                ContextCompat.RECEIVER_NOT_EXPORTED
        );
        receiverRegistered = true;
    }

    private void unregisterAudioDeviceReceiver() {
        if (!receiverRegistered || audioDeviceReceiver == null) {
            return;
        }
        try {
            unregisterReceiver(audioDeviceReceiver);
        } catch (IllegalArgumentException ignored) {
            // Receiver was already unregistered.
        }
        receiverRegistered = false;
        audioDeviceReceiver = null;
    }
}
