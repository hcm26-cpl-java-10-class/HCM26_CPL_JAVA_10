package com.example.starter_project_2025.system.auth.twofactor;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

@Service
public class TotpService {

    static final int TIME_STEP_SECONDS = 30;
    private static final int SECRET_BYTES = 20;
    private static final int CODE_DIGITS = 6;
    private static final int CODE_MODULUS = 1_000_000;
    private static final String OTP_AUTH_PREFIX = "otpauth://totp/";

    private final Clock clock;
    private final SecureRandom secureRandom;

    public TotpService() {
        this(Clock.systemUTC(), new SecureRandom());
    }

    TotpService(Clock clock, SecureRandom secureRandom) {
        this.clock = clock;
        this.secureRandom = secureRandom;
    }

    public String generateSecret() {
        byte[] secret = new byte[SECRET_BYTES];
        secureRandom.nextBytes(secret);
        return encodeBase32(secret);
    }

    public String createOtpAuthUri(String issuer, String accountName, String secret) {
        String label = encodeUriComponent(issuer) + ":" + encodeUriComponent(accountName);
        return OTP_AUTH_PREFIX + label
                + "?secret=" + encodeUriComponent(secret)
                + "&issuer=" + encodeUriComponent(issuer)
                + "&algorithm=SHA1&digits=" + CODE_DIGITS
                + "&period=" + TIME_STEP_SECONDS;
    }

    public String createQrDataUri(String otpAuthUri) {
        try {
            var matrix = new QRCodeWriter().encode(otpAuthUri, BarcodeFormat.QR_CODE, 240, 240);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", output);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(output.toByteArray());
        } catch (WriterException | IOException exception) {
            throw new IllegalStateException("Could not generate the authenticator QR code", exception);
        }
    }

    public OptionalLong verifyCode(String base32Secret, String suppliedCode) {
        return verifyCodeAt(base32Secret, suppliedCode, clock.instant());
    }

    OptionalLong verifyCodeAt(String base32Secret, String suppliedCode, Instant now) {
        if (suppliedCode == null || suppliedCode.length() != CODE_DIGITS
                || !suppliedCode.chars().allMatch(character -> character >= '0' && character <= '9')) {
            return OptionalLong.empty();
        }

        long currentStep = now.getEpochSecond() / TIME_STEP_SECONDS;
        long matchedStep = -1;
        byte[] suppliedBytes = suppliedCode.getBytes(StandardCharsets.US_ASCII);
        byte[] secretBytes = decodeBase32(base32Secret);

        for (long offset = -1; offset <= 1; offset++) {
            long candidateStep = currentStep + offset;
            if (candidateStep < 0) {
                continue;
            }
            byte[] expectedBytes = codeForStep(secretBytes, candidateStep)
                    .getBytes(StandardCharsets.US_ASCII);
            if (MessageDigest.isEqual(expectedBytes, suppliedBytes)) {
                matchedStep = candidateStep;
            }
        }

        return matchedStep < 0 ? OptionalLong.empty() : OptionalLong.of(matchedStep);
    }

    String codeForStep(String base32Secret, long timeStep) {
        return codeForStep(decodeBase32(base32Secret), timeStep);
    }

    private String codeForStep(byte[] secret, long timeStep) {
        byte[] counter = new byte[Long.BYTES];
        for (int index = 0; index < counter.length; index++) {
            counter[counter.length - 1 - index] = (byte) (timeStep >>> (index * Byte.SIZE));
        }

        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(secret, "HmacSHA1"));
            byte[] hash = mac.doFinal(counter);
            int offset = hash[hash.length - 1] & 0x0f;
            int binaryCode = ((hash[offset] & 0x7f) << 24)
                    | ((hash[offset + 1] & 0xff) << 16)
                    | ((hash[offset + 2] & 0xff) << 8)
                    | (hash[offset + 3] & 0xff);
            return String.format(Locale.ROOT, "%06d", binaryCode % CODE_MODULUS);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("HmacSHA1 is unavailable", exception);
        }
    }

    private String encodeBase32(byte[] bytes) {
        final char[] alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".toCharArray();
        StringBuilder encoded = new StringBuilder((bytes.length * 8 + 4) / 5);
        int buffer = 0;
        int bitsInBuffer = 0;

        for (byte value : bytes) {
            buffer = (buffer << 8) | (value & 0xff);
            bitsInBuffer += 8;
            while (bitsInBuffer >= 5) {
                encoded.append(alphabet[(buffer >>> (bitsInBuffer - 5)) & 0x1f]);
                bitsInBuffer -= 5;
            }
        }
        if (bitsInBuffer > 0) {
            encoded.append(alphabet[(buffer << (5 - bitsInBuffer)) & 0x1f]);
        }
        return encoded.toString();
    }

    private byte[] decodeBase32(String encoded) {
        if (encoded == null || encoded.isBlank()) {
            throw new IllegalArgumentException("TOTP secret is required");
        }

        String normalized = encoded.replace("=", "").toUpperCase(Locale.ROOT);
        byte[] decoded = new byte[normalized.length() * 5 / 8];
        int buffer = 0;
        int bitsInBuffer = 0;
        int outputIndex = 0;

        for (int index = 0; index < normalized.length(); index++) {
            char character = normalized.charAt(index);
            int value;
            if (character >= 'A' && character <= 'Z') {
                value = character - 'A';
            } else if (character >= '2' && character <= '7') {
                value = character - '2' + 26;
            } else {
                throw new IllegalArgumentException("TOTP secret is not valid Base32");
            }

            buffer = (buffer << 5) | value;
            bitsInBuffer += 5;
            if (bitsInBuffer >= 8) {
                decoded[outputIndex++] = (byte) (buffer >>> (bitsInBuffer - 8));
                bitsInBuffer -= 8;
            }
        }
        if (outputIndex != decoded.length) {
            throw new IllegalArgumentException("TOTP secret is not valid Base32");
        }
        return decoded;
    }

    private String encodeUriComponent(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
