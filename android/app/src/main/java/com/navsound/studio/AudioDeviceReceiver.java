package com.navsound.studio;

import android.bluetooth.BluetoothHeadset;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;

/**
 * Dynamically registered receiver for audio output changes (wired/BT disconnect
 * and headset connect). Does not access BluetoothDevice name/address so it
 * remains permission-safe on Android 12–17 (targetSdk 37).
 */
public class AudioDeviceReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) {
            return;
        }

        String action = intent.getAction();
        switch (action) {
            case AudioManager.ACTION_AUDIO_BECOMING_NOISY:
                NativePlaybackPlugin.emitMediaAction("becomingNoisy", null);
                break;

            case Intent.ACTION_HEADSET_PLUG: {
                int state = intent.getIntExtra("state", -1);
                if (state == 1) {
                    NativePlaybackPlugin.emitMediaAction("headsetConnected", null);
                }
                break;
            }

            case BluetoothHeadset.ACTION_CONNECTION_STATE_CHANGED: {
                int state = intent.getIntExtra(BluetoothProfile.EXTRA_STATE, -1);
                if (state == BluetoothProfile.STATE_CONNECTED) {
                    NativePlaybackPlugin.emitMediaAction("headsetConnected", null);
                }
                break;
            }

            default:
                break;
        }
    }
}
