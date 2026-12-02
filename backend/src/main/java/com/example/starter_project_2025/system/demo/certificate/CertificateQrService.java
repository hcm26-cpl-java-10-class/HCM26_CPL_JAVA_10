package com.example.starter_project_2025.system.demo.certificate;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageConfig;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Generates scannable QR code PNG images encoding the public certificate verification URL.
 * <p>
 * When running locally with {@code app.frontend-domain=http://localhost:...}, automatically
 * resolves the host machine's active LAN IPv4 address so mobile phones on the same network
 * can open the scanned QR link instead of hitting their own loopback interface.
 */
@Service
@Slf4j
public class CertificateQrService {

    private static final int DEFAULT_SIZE = 240;
    private static final String DEFAULT_LOCAL_ORIGIN = "http://localhost:5173";

    @Value("${app.frontend-domain:http://localhost:5173}")
    private String frontendDomain = DEFAULT_LOCAL_ORIGIN;

    public byte[] generateVerificationQrPng(UUID verificationToken) {
        return generateVerificationQrPng(verificationToken, null);
    }

    public byte[] generateVerificationQrPng(UUID verificationToken, String requestOrigin) {
        Objects.requireNonNull(verificationToken, "Verification token is required");
        String verificationUrl = buildVerificationUrl(verificationToken, requestOrigin);
        return encodePng(verificationUrl, DEFAULT_SIZE);
    }

    public String buildVerificationUrl(UUID verificationToken, String requestOrigin) {
        Objects.requireNonNull(verificationToken, "Verification token is required");
        String base = resolvePublicFrontendBase(requestOrigin);
        return base + "/verify-certificate/" + verificationToken;
    }

    String resolvePublicFrontendBase(String requestOrigin) {
        URI configuredUri = parseValidHttpUri(frontendDomain);
        URI callerUri = parseValidHttpUri(requestOrigin);

        // 1. If a non-localhost production/staging/tunnel domain is explicitly configured, always use it.
        if (configuredUri != null && !isLoopbackHost(configuredUri.getHost())) {
            return formatOrigin(configuredUri.getScheme(), configuredUri.getHost(), configuredUri.getPort());
        }

        // 2. If caller already accessed the app via a non-localhost origin (LAN IP, tunnel, domain), reuse it.
        if (callerUri != null && !isLoopbackHost(callerUri.getHost())) {
            return formatOrigin(callerUri.getScheme(), callerUri.getHost(), callerUri.getPort());
        }

        // 3. Local development with localhost/127.0.0.1: replace host with active LAN IPv4 so phones can reach it.
        URI baseUri = callerUri != null ? callerUri : configuredUri;
        String scheme = baseUri != null && baseUri.getScheme() != null ? baseUri.getScheme() : "http";
        int port = baseUri != null && baseUri.getPort() > 0 ? baseUri.getPort() : 5173;

        String lanIp = detectLanIpv4();
        if (lanIp != null && !lanIp.isBlank()) {
            return formatOrigin(scheme, lanIp, port);
        }

        String fallbackHost = baseUri != null && baseUri.getHost() != null ? baseUri.getHost() : "localhost";
        return formatOrigin(scheme, fallbackHost, port);
    }

    protected String detectLanIpv4() {
        // Primary: ask OS routing table which outbound IPv4 interface reaches external networks (no packet sent).
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.connect(InetAddress.getByName("8.8.8.8"), 53);
            InetAddress local = socket.getLocalAddress();
            if (local instanceof Inet4Address && !local.isLoopbackAddress() && !local.isAnyLocalAddress()) {
                return local.getHostAddress();
            }
        } catch (Exception ignored) {
            // Fall through to interface enumeration
        }

        // Fallback: scan active non-loopback IPv4 interfaces.
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            String fallbackSiteLocal = null;
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nic = interfaces.nextElement();
                if (!nic.isUp() || nic.isLoopback() || nic.isVirtual()) {
                    continue;
                }
                String display = nic.getDisplayName() == null ? "" : nic.getDisplayName().toLowerCase(Locale.ROOT);
                boolean looksVirtual = display.contains("virtual") || display.contains("vmware")
                        || display.contains("vbox") || display.contains("hyper-v") || display.contains("loopback");

                Enumeration<InetAddress> addresses = nic.getInetAddresses();
                while (addresses.hasMoreElements()) {
                    InetAddress addr = addresses.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress() && addr.isSiteLocalAddress()) {
                        String ip = addr.getHostAddress();
                        if (!looksVirtual && !ip.startsWith("192.168.137.")) {
                            return ip;
                        }
                        if (fallbackSiteLocal == null) {
                            fallbackSiteLocal = ip;
                        }
                    }
                }
            }
            return fallbackSiteLocal;
        } catch (Exception ex) {
            log.debug("Could not detect LAN IPv4 address for certificate QR: {}", ex.getMessage());
            return null;
        }
    }

    private static URI parseValidHttpUri(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(raw.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null || host.isBlank()) {
                return null;
            }
            if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                return null;
            }
            return uri;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static boolean isLoopbackHost(String host) {
        if (host == null) return true;
        String lower = host.trim().toLowerCase(Locale.ROOT);
        return "localhost".equals(lower) || "127.0.0.1".equals(lower) || "::1".equals(lower) || "[::1]".equals(lower);
    }

    private static String formatOrigin(String scheme, String host, int port) {
        boolean defaultPort = ("http".equalsIgnoreCase(scheme) && port == 80)
                || ("https".equalsIgnoreCase(scheme) && port == 443)
                || port <= 0;
        return defaultPort
                ? scheme.toLowerCase(Locale.ROOT) + "://" + host
                : scheme.toLowerCase(Locale.ROOT) + "://" + host + ":" + port;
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

    void setFrontendDomainForTest(String frontendDomain) {
        this.frontendDomain = frontendDomain;
    }
}
