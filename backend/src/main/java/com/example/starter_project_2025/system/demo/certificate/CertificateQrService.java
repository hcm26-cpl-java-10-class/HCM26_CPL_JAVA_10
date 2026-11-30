package com.example.starter_project_2025.system.demo.certificate;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageConfig;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

/**
 * Generates scannable QR code PNG images encoding the public certificate verification URL.
 */
@Service
public class CertificateQrService {

    private static final int DEFAULT_SIZE = 240;

    @Value("${app.frontend-domain:http://localhost:5173}")
    private String frontendDomain;

    public byte[] generateVerificationQrPng(UUID verificationToken) {
        String base = (frontendDomain == null || frontendDomain.isBlank())
                ? "http://localhost:5173"
                : frontendDomain.trim().replaceAll("/+$", "");
        String verificationUrl = base + "/verify-certificate/" + verificationToken;
        return encodePng(verificationUrl, DEFAULT_SIZE);
    }

    public byte[] encodePng(String content, int size) {
        try {
            QRCodeWriter writer = new QRCodeWriter();
            Map<EncodeHintType, Object> hints = Map.of(
                    EncodeHintType.CHARACTER_SET, StandardCharsets.UTF_8.name(),
                    EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M,
                    EncodeHintType.MARGIN, 1
            );
            BitMatrix matrix = writer.encode(content, BarcodeFormat.QR_CODE, size, size, hints);
            MatrixToImageConfig config = new MatrixToImageConfig(0xFF0F172A, 0xFFFFFFFF);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", output, config);
            return output.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate certificate QR code", ex);
        }
    }
}
