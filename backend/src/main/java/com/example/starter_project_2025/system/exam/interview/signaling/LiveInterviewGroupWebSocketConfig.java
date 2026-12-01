package com.example.starter_project_2025.system.exam.interview.signaling;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
@RequiredArgsConstructor
public class LiveInterviewGroupWebSocketConfig implements WebSocketConfigurer {

    private final LiveInterviewGroupSignalingHandler handler;
    private final LiveInterviewGroupWebSocketHandshakeInterceptor handshakeInterceptor;

    @Value("${app.frontend-domain:http://localhost:5173}")
    private String frontendDomain;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(handler, "/ws/live-interview-group")
                .addInterceptors(handshakeInterceptor)
                .setAllowedOriginPatterns(
                        frontendDomain,
                        "http://localhost:*",
                        "http://127.0.0.1:*",
                        "http://192.168.*.*:*"
                );
    }
}
