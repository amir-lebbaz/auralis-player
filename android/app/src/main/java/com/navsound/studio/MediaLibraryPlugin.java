package com.navsound.studio;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Size;

import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native MediaStore audio scanner with cached 256px WebP album art extraction.
 * Never returns raw content:// URIs as displayable albumArtPath values; JS
 * converts the returned absolute cache file path via Capacitor.convertFileSrc().
 */
@CapacitorPlugin(
        name = "MediaLibrary",
        permissions = {
                @Permission(alias = "audioMedia", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
                @Permission(alias = "audioStorage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
                @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
        }
)
public class MediaLibraryPlugin extends Plugin {

    private static final double DEFAULT_MIN_DURATION_SEC = 30.0;
    private static final String[] DEFAULT_EXCLUDED_FOLDERS = {
            "WhatsApp Audio",
            "Recordings",
            "Ringtones"
    };
    private static final int ART_MAX_DIM_PX = 256;
    private static final int ART_WEBP_QUALITY = 82;
    private static final String ART_CACHE_DIR = "album_art";
    private static final Uri ALBUM_ART_CONTENT_URI = Uri.parse("content://media/external/audio/albumart");

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        call.resolve(buildPermissionResponse());
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (hasAudioPermission()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasNotificationPermission()) {
                requestPermissionForAlias("notifications", call, "onPermissionResult");
                return;
            }
            call.resolve(buildPermissionResponse());
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(
                    new String[] { "audioMedia", "notifications" },
                    call,
                    "onPermissionResult"
            );
        } else {
            requestPermissionForAlias("audioStorage", call, "onPermissionResult");
        }
    }

    @PermissionCallback
    private void onPermissionResult(PluginCall call) {
        call.resolve(buildPermissionResponse());
    }

    @PluginMethod
    public void scanAudio(PluginCall call) {
        if (!hasAudioPermission()) {
            call.reject("Audio storage permission not granted", "PERMISSION_DENIED");
            return;
        }

        Double minDurationObj = call.getDouble("minDurationSec");
        double minDurationSec = (minDurationObj != null && !Double.isNaN(minDurationObj))
                ? Math.max(0.0, minDurationObj)
                : DEFAULT_MIN_DURATION_SEC;
        long minDurationMs = Math.round(minDurationSec * 1000.0);

        List<String> excludedFolders = parseExcludedFolders(call.getArray("excludedFolders"));

        Context context = getContext().getApplicationContext();
        executor.execute(() -> {
            try {
                JSArray tracks = queryAudioTracks(context, minDurationMs, excludedFolders);
                JSObject result = new JSObject();
                result.put("tracks", tracks);
                call.resolve(result);
            } catch (Exception ex) {
                call.reject("Failed to scan audio library: " + ex.getMessage(), ex);
            }
        });
    }

    private JSObject buildPermissionResponse() {
        boolean audioGranted = hasAudioPermission();
        boolean notificationsGranted = hasNotificationPermission();

        JSObject ret = new JSObject();
        ret.put("granted", audioGranted);
        ret.put("status", audioGranted ? "granted" : "denied");
        ret.put("audioGranted", audioGranted);
        ret.put("notificationsGranted", notificationsGranted);
        return ret;
    }

    private boolean hasAudioPermission() {
        Context context = getContext();
        if (context == null) {
            return false;
        }
        String perm = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                ? Manifest.permission.READ_MEDIA_AUDIO
                : Manifest.permission.READ_EXTERNAL_STORAGE;
        return ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        Context context = getContext();
        if (context == null) {
            return false;
        }
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    private List<String> parseExcludedFolders(@Nullable JSArray rawArray) {
        List<String> excluded = new ArrayList<>();
        if (rawArray == null) {
            for (String folder : DEFAULT_EXCLUDED_FOLDERS) {
                excluded.add(folder.toLowerCase(Locale.ROOT));
            }
            return excluded;
        }

        for (int i = 0; i < rawArray.length(); i++) {
            try {
                String value = rawArray.getString(i);
                if (value != null && !value.trim().isEmpty()) {
                    excluded.add(value.trim().toLowerCase(Locale.ROOT));
                }
            } catch (JSONException ignored) {
                // Skip non-string array entries.
            }
        }
        return excluded;
    }

    private JSArray queryAudioTracks(
            Context context,
            long minDurationMs,
            List<String> excludedFolders
    ) {
        JSArray tracks = new JSArray();
        ContentResolver resolver = context.getContentResolver();

        File artCacheDir = new File(context.getCacheDir(), ART_CACHE_DIR);
        if (!artCacheDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            artCacheDir.mkdirs();
        }
        Set<String> missingArtKeys = new HashSet<>();

        List<String> projectionList = new ArrayList<>();
        projectionList.add(MediaStore.Audio.Media._ID);
        projectionList.add(MediaStore.Audio.Media.TITLE);
        projectionList.add(MediaStore.Audio.Media.ARTIST);
        projectionList.add(MediaStore.Audio.Media.ALBUM);
        projectionList.add(MediaStore.Audio.Media.ALBUM_ID);
        projectionList.add(MediaStore.Audio.Media.DURATION);
        projectionList.add(MediaStore.Audio.Media.DATA);
        projectionList.add(MediaStore.Audio.Media.SIZE);
        projectionList.add(MediaStore.Audio.Media.DATE_ADDED);
        projectionList.add(MediaStore.Audio.Media.MIME_TYPE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projectionList.add(MediaStore.Audio.Media.RELATIVE_PATH);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            projectionList.add(MediaStore.Audio.Media.BITRATE);
        }

        String[] projection = projectionList.toArray(new String[0]);
        String selection = MediaStore.Audio.Media.DURATION + " >= ?"
                + " AND " + MediaStore.Audio.Media.IS_RINGTONE + " = 0"
                + " AND " + MediaStore.Audio.Media.IS_NOTIFICATION + " = 0"
                + " AND " + MediaStore.Audio.Media.IS_ALARM + " = 0";
        String[] selectionArgs = new String[] { String.valueOf(minDurationMs) };
        String sortOrder = MediaStore.Audio.Media.DATE_ADDED + " DESC";

        try (Cursor cursor = resolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                sortOrder
        )) {
            if (cursor == null) {
                return tracks;
            }

            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
            int titleCol = cursor.getColumnIndex(MediaStore.Audio.Media.TITLE);
            int artistCol = cursor.getColumnIndex(MediaStore.Audio.Media.ARTIST);
            int albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM);
            int albumIdCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID);
            int durationCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION);
            int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);
            int sizeCol = cursor.getColumnIndex(MediaStore.Audio.Media.SIZE);
            int dateAddedCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATE_ADDED);
            int mimeTypeCol = cursor.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE);
            int bitrateCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? cursor.getColumnIndex(MediaStore.Audio.Media.BITRATE)
                    : -1;
            int relPathCol = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
                    : -1;

            while (cursor.moveToNext()) {
                long id = cursor.getLong(idCol);
                long durationMs = durationCol >= 0 ? cursor.getLong(durationCol) : 0L;
                if (durationMs < minDurationMs) {
                    continue;
                }

                String filePath = dataCol >= 0 ? nullToEmpty(cursor.getString(dataCol)) : "";
                String relPath = relPathCol >= 0 ? nullToEmpty(cursor.getString(relPathCol)) : "";
                String folderName = extractFolderName(relPath, filePath);

                if (isExcluded(folderName, filePath, relPath, excludedFolders)) {
                    continue;
                }

                long albumId = albumIdCol >= 0 ? cursor.getLong(albumIdCol) : -1L;
                String title = normalizeMetadata(
                        titleCol >= 0 ? cursor.getString(titleCol) : null,
                        extractTitleFromPath(filePath)
                );
                String artist = normalizeMetadata(
                        artistCol >= 0 ? cursor.getString(artistCol) : null,
                        "Unknown Artist"
                );
                String album = normalizeMetadata(
                        albumCol >= 0 ? cursor.getString(albumCol) : null,
                        "Unknown Album"
                );
                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0L;
                long dateAddedMs = dateAddedCol >= 0 ? cursor.getLong(dateAddedCol) * 1000L : 0L;
                String mimeType = normalizeMetadata(
                        mimeTypeCol >= 0 ? cursor.getString(mimeTypeCol) : null,
                        "audio/mpeg"
                );
                int bitrateKbps = 0;
                if (bitrateCol >= 0 && !cursor.isNull(bitrateCol)) {
                    int rawBitrate = cursor.getInt(bitrateCol);
                    bitrateKbps = rawBitrate > 0 ? Math.round(rawBitrate / 1000f) : 0;
                }

                Uri contentUri = ContentUris.withAppendedId(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        id
                );

                String albumArtPath = extractOrGetCachedAlbumArt(
                        resolver,
                        artCacheDir,
                        id,
                        albumId,
                        contentUri,
                        missingArtKeys
                );

                JSObject item = new JSObject();
                item.put("id", String.valueOf(id));
                item.put("title", title);
                item.put("artist", artist);
                item.put("album", album);
                item.put("duration", durationMs / 1000.0);
                item.put("folderName", folderName);
                item.put("filePath", filePath);
                item.put("contentUri", contentUri.toString());
                item.put("albumArtPath", albumArtPath != null ? albumArtPath : JSONObject.NULL);
                item.put("size", size);
                item.put("dateAdded", dateAddedMs);
                item.put("bitrate", bitrateKbps);
                item.put("mimeType", mimeType);

                tracks.put(item);
            }
        }

        return tracks;
    }

    @Nullable
    private String extractOrGetCachedAlbumArt(
            ContentResolver resolver,
            File cacheDir,
            long trackId,
            long albumId,
            Uri trackContentUri,
            Set<String> missingArtKeys
    ) {
        String key = albumId > 0 ? ("album_" + albumId) : ("track_" + trackId);
        File targetFile = new File(cacheDir, key + ".webp");

        if (targetFile.exists() && targetFile.length() > 0) {
            return targetFile.getAbsolutePath();
        }
        if (missingArtKeys.contains(key)) {
            return null;
        }

        Bitmap bitmap = loadAlbumArtBitmap(resolver, albumId, trackContentUri);
        if (bitmap == null) {
            missingArtKeys.add(key);
            return null;
        }

        Bitmap scaled = scaleDownToMax(bitmap, ART_MAX_DIM_PX);
        boolean saved = writeWebpFile(scaled, targetFile);

        if (scaled != bitmap && !scaled.isRecycled()) {
            scaled.recycle();
        }
        if (!bitmap.isRecycled()) {
            bitmap.recycle();
        }

        if (!saved) {
            missingArtKeys.add(key);
            return null;
        }
        return targetFile.getAbsolutePath();
    }

    @Nullable
    private Bitmap loadAlbumArtBitmap(
            ContentResolver resolver,
            long albumId,
            Uri trackContentUri
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                Bitmap thumb = resolver.loadThumbnail(
                        trackContentUri,
                        new Size(ART_MAX_DIM_PX, ART_MAX_DIM_PX),
                        null
                );
                if (thumb != null) {
                    return thumb;
                }
            } catch (IOException | SecurityException | IllegalArgumentException ignored) {
                // Fall through to album art URI / legacy fallback.
            }

            if (albumId > 0) {
                try {
                    Uri albumUri = ContentUris.withAppendedId(ALBUM_ART_CONTENT_URI, albumId);
                    Bitmap thumb = resolver.loadThumbnail(
                            albumUri,
                            new Size(ART_MAX_DIM_PX, ART_MAX_DIM_PX),
                            null
                    );
                    if (thumb != null) {
                        return thumb;
                    }
                } catch (IOException | SecurityException | IllegalArgumentException ignored) {
                    // Fall through to legacy column lookup.
                }
            }
        }

        if (albumId > 0) {
            return loadLegacyAlbumArt(resolver, albumId);
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    @Nullable
    private Bitmap loadLegacyAlbumArt(ContentResolver resolver, long albumId) {
        String[] projection = new String[] { MediaStore.Audio.Albums.ALBUM_ART };
        String selection = MediaStore.Audio.Albums._ID + " = ?";
        String[] args = new String[] { String.valueOf(albumId) };

        try (Cursor cursor = resolver.query(
                MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,
                projection,
                selection,
                args,
                null
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                String path = cursor.getString(0);
                if (path != null && !path.isEmpty()) {
                    File file = new File(path);
                    if (file.exists() && file.canRead()) {
                        return decodeSampledBitmap(path, ART_MAX_DIM_PX);
                    }
                }
            }
        } catch (Exception ignored) {
            return null;
        }
        return null;
    }

    @Nullable
    private static Bitmap decodeSampledBitmap(String path, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            return null;
        }

        int sampleSize = 1;
        while ((bounds.outWidth / sampleSize) > maxDim * 2
                || (bounds.outHeight / sampleSize) > maxDim * 2) {
            sampleSize *= 2;
        }

        BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
        decodeOpts.inSampleSize = sampleSize;
        return BitmapFactory.decodeFile(path, decodeOpts);
    }

    private static Bitmap scaleDownToMax(Bitmap source, int maxDim) {
        int width = source.getWidth();
        int height = source.getHeight();
        int largest = Math.max(width, height);
        if (largest <= maxDim || largest <= 0) {
            return source;
        }
        float scale = (float) maxDim / (float) largest;
        int targetW = Math.max(1, Math.round(width * scale));
        int targetH = Math.max(1, Math.round(height * scale));
        return Bitmap.createScaledBitmap(source, targetW, targetH, true);
    }

    @SuppressWarnings("deprecation")
    private static boolean writeWebpFile(Bitmap bitmap, File targetFile) {
        File tempFile = new File(targetFile.getParentFile(), targetFile.getName() + ".tmp");
        Bitmap.CompressFormat format = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? Bitmap.CompressFormat.WEBP_LOSSY
                : Bitmap.CompressFormat.WEBP;

        try (FileOutputStream out = new FileOutputStream(tempFile)) {
            boolean compressed = bitmap.compress(format, ART_WEBP_QUALITY, out);
            out.flush();
            if (!compressed) {
                //noinspection ResultOfMethodCallIgnored
                tempFile.delete();
                return false;
            }
        } catch (IOException ex) {
            //noinspection ResultOfMethodCallIgnored
            tempFile.delete();
            return false;
        }

        if (tempFile.renameTo(targetFile)) {
            return true;
        }
        //noinspection ResultOfMethodCallIgnored
        tempFile.delete();
        return false;
    }

    private static boolean isExcluded(
            String folderName,
            String filePath,
            String relativePath,
            List<String> excludedFolders
    ) {
        if (excludedFolders.isEmpty()) {
            return false;
        }
        String folderLower = folderName.toLowerCase(Locale.ROOT);
        String pathLower = filePath.toLowerCase(Locale.ROOT);
        String relLower = relativePath.toLowerCase(Locale.ROOT);

        for (String excluded : excludedFolders) {
            if (folderLower.equals(excluded)
                    || folderLower.contains(excluded)
                    || pathLower.contains(excluded)
                    || relLower.contains(excluded)) {
                return true;
            }
        }
        return false;
    }

    private static String extractFolderName(String relativePath, String filePath) {
        if (!relativePath.isEmpty()) {
            String trimmed = relativePath;
            while (trimmed.endsWith("/")) {
                trimmed = trimmed.substring(0, trimmed.length() - 1);
            }
            int lastSlash = trimmed.lastIndexOf('/');
            String segment = lastSlash >= 0 ? trimmed.substring(lastSlash + 1) : trimmed;
            if (!segment.isEmpty()) {
                return segment;
            }
        }

        if (!filePath.isEmpty()) {
            File parent = new File(filePath).getParentFile();
            if (parent != null && parent.getName() != null && !parent.getName().isEmpty()) {
                return parent.getName();
            }
        }

        return "Music";
    }

    private static String extractTitleFromPath(String filePath) {
        if (filePath.isEmpty()) {
            return "Unknown Title";
        }
        String name = new File(filePath).getName();
        int dot = name.lastIndexOf('.');
        if (dot > 0) {
            return name.substring(0, dot);
        }
        return name.isEmpty() ? "Unknown Title" : name;
    }

    private static String normalizeMetadata(@Nullable String value, String fallback) {
        if (value == null) {
            return fallback;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty() || "<unknown>".equalsIgnoreCase(trimmed)) {
            return fallback;
        }
        return trimmed;
    }

    private static String nullToEmpty(@Nullable String value) {
        return value != null ? value : "";
    }
}
