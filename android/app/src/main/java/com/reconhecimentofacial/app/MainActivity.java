package com.reconhecimentofacial.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins locais precisam ser registrados antes de super.onCreate
        registerPlugin(KioskPlugin.class);
        registerPlugin(SecureKeyPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
