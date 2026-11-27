package com.reconhecimentofacial.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.KeyStore;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Entrega ao app a chave que criptografa os dados (pessoas, biometria, histórico).
 * Essa chave fica guardada cifrada por uma chave-mestra do Android Keystore,
 * que nunca sai do hardware de segurança do aparelho.
 */
@CapacitorPlugin(name = "SecureKey")
public class SecureKeyPlugin extends Plugin {

    private static final String MASTER_ALIAS = "controle_acesso_master";
    private static final String PREFS = "secure_key";
    private static final String DATA_KEY = "data_key";

    @PluginMethod
    public void getDataKey(PluginCall call) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            SecretKey master = getOrCreateMasterKey();
            String stored = prefs.getString(DATA_KEY, null);
            byte[] dataKey;

            if (stored == null) {
                dataKey = new byte[32];
                new SecureRandom().nextBytes(dataKey);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, master);
                String wrapped = encode(cipher.getIV()) + ":" + encode(cipher.doFinal(dataKey));
                if (!prefs.edit().putString(DATA_KEY, wrapped).commit()) {
                    throw new IllegalStateException("Não foi possível salvar a chave");
                }
            } else {
                String[] parts = stored.split(":");
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, master, new GCMParameterSpec(128, decode(parts[0])));
                dataKey = cipher.doFinal(decode(parts[1]));
            }

            JSObject result = new JSObject();
            result.put("key", encode(dataKey));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Falha ao acessar a chave segura do aparelho", e);
        }
    }

    private SecretKey getOrCreateMasterKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(MASTER_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(MASTER_ALIAS, null)).getSecretKey();
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
            MASTER_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return generator.generateKey();
    }

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private static byte[] decode(String text) {
        return Base64.decode(text, Base64.NO_WRAP);
    }
}
