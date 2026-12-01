package com.example.starter_project_2025.system.auth.twofactor;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

@Service
public class TwoFactorSecretEncryptionService {

    private static final int NONCE_LENGTH_BYTES = 12;
    private static final int TAG_LENGTH_BITS = 128;
    private static final String CIPHERTEXT_VERSION = "v1:";

    private final byte[] keyBytes;
    private final SecureRandom secureRandom = new SecureRandom();

    public TwoFactorSecretEncryptionService(
            @Value("${app.security.2fa.encryption-key:}") String encodedKey,
            Environment environment
    ) {
        if (encodedKey == null || encodedKey.isBlank()) {
            if (!environment.acceptsProfiles(Profiles.of("local", "dev", "test"))) {
                throw new IllegalStateException(
                        "APP_SECURITY_2FA_ENCRYPTION_KEY must be configured outside development profiles");
            }
            keyBytes = null;
            return;
        }

        try {
            keyBytes = Base64.getDecoder().decode(encodedKey);
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException(
                    "APP_SECURITY_2FA_ENCRYPTION_KEY must be Base64-encoded", exception);
        }
        if (keyBytes.length != 32) {
            throw new IllegalStateException(
                    "APP_SECURITY_2FA_ENCRYPTION_KEY must decode to exactly 32 bytes");
        }
    }

    public String encrypt(Long userId, String plaintext) {
        requireKey(userId, plaintext);
        byte[] nonce = new byte[NONCE_LENGTH_BYTES];
        secureRandom.nextBytes(nonce);

        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(keyBytes, "AES"),
                    new GCMParameterSpec(TAG_LENGTH_BITS, nonce));
            cipher.updateAAD(aad(userId));
            byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            byte[] payload = ByteBuffer.allocate(nonce.length + encrypted.length)
                    .put(nonce)
                    .put(encrypted)
                    .array();
            return CIPHERTEXT_VERSION + Base64.getEncoder().encodeToString(payload);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Could not encrypt the TOTP secret", exception);
        }
    }

    public String decrypt(Long userId, String ciphertext) {
        if (keyBytes == null) {
            throw new IllegalStateException("Configure APP_SECURITY_2FA_ENCRYPTION_KEY before using 2FA");
        }
        if (userId == null || userId <= 0 || ciphertext == null
                || !ciphertext.startsWith(CIPHERTEXT_VERSION)) {
            throw new IllegalArgumentException("Encrypted TOTP secret is invalid");
        }

        try {
            byte[] payload = Base64.getDecoder().decode(ciphertext.substring(CIPHERTEXT_VERSION.length()));
            if (payload.length <= NONCE_LENGTH_BYTES) {
                throw new IllegalArgumentException("Encrypted TOTP secret is invalid");
            }
            ByteBuffer buffer = ByteBuffer.wrap(payload);
            byte[] nonce = new byte[NONCE_LENGTH_BYTES];
            buffer.get(nonce);
            byte[] encrypted = new byte[buffer.remaining()];
            buffer.get(encrypted);

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(keyBytes, "AES"),
                    new GCMParameterSpec(TAG_LENGTH_BITS, nonce));
            cipher.updateAAD(aad(userId));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException exception) {
            throw new IllegalStateException("Could not decrypt the TOTP secret", exception);
        }
    }

    private void requireKey(Long userId, String plaintext) {
        if (keyBytes == null) {
            throw new IllegalStateException("Configure APP_SECURITY_2FA_ENCRYPTION_KEY before using 2FA");
        }
        if (userId == null || userId <= 0 || plaintext == null || plaintext.isBlank()) {
            throw new IllegalArgumentException("A valid user and TOTP secret are required");
        }
    }

    private byte[] aad(Long userId) {
        return ("fams-2fa-secret:" + userId + ":v1").getBytes(StandardCharsets.UTF_8);
    }
}
