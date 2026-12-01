package com.aslikaata.customer;

import android.Manifest;
import android.util.Log;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

/** Keep optional Firebase configuration failures on the plugin's registrationError event. */
@CapacitorPlugin(
    name = "PushNotifications",
    permissions = @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "receive")
)
public class SafePushNotificationsPlugin extends PushNotificationsPlugin {
    @Override
    @PluginMethod
    public void register(PluginCall call) {
        try {
            super.register(call);
        } catch (IllegalStateException exception) {
            String message = "Push registration unavailable. Check this app's Firebase google-services.json configuration.";
            Log.w("SafePushNotifications", message, exception);
            // Match the Push Notifications plugin's normal asynchronous error contract.
            // A rejected native call is forwarded as console.error by Capacitor, which
            // opens Next's dev overlay even when the JavaScript caller handles it.
            sendError(message);
            call.resolve();
        }
    }

    @Override
    @PluginMethod
    public void unregister(PluginCall call) {
        try {
            super.unregister(call);
        } catch (IllegalStateException exception) {
            Log.w("SafePushNotifications", "Push unregistration unavailable: Firebase is not configured.", exception);
            call.resolve();
        }
    }
}
