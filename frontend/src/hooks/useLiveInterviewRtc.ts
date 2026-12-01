import { useCallback, useEffect, useRef, useState } from "react";
import {
    ICE_SERVERS,
    connectLiveInterviewSignaling,
    preferVp8,
    type LiveInterviewRole,
    type LiveInterviewSignalingClient,
    type LiveInterviewSignalingMessage,
} from "@/lib/live-interview-rtc";

export type LiveInterviewRtcStatus = "off" | "connecting" | "waiting" | "live" | "error";

export interface LiveRemoteMediaState {
    camEnabled: boolean;
    micEnabled: boolean;
}

export interface UseLiveInterviewRtcOptions {
    sessionId: number | null | undefined;
    participantId: number | null | undefined;
    role: LiveInterviewRole;
    enabled?: boolean;
    initialCamEnabled?: boolean;
    initialMicEnabled?: boolean;
    onEvent?: (message: LiveInterviewSignalingMessage) => void;
    onCallEnded?: (reason?: string) => void;
}

export function useLiveInterviewRtc({
    sessionId,
    participantId,
    role,
    enabled = true,
    initialCamEnabled = true,
    initialMicEnabled = true,
    onEvent,
    onCallEnded,
}: UseLiveInterviewRtcOptions) {
    const [status, setStatus] = useState<LiveInterviewRtcStatus>("off");
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [camEnabled, setCamEnabled] = useState(initialCamEnabled);
    const [micEnabled, setMicEnabled] = useState(initialMicEnabled);
    const [mediaError, setMediaError] = useState<string | null>(null);
    const [remoteMediaState, setRemoteMediaState] = useState<LiveRemoteMediaState>({
        camEnabled: true,
        micEnabled: true,
    });

    const localStreamRef = useRef<MediaStream | null>(null);
    const audioSenderRef = useRef<RTCRtpSender | null>(null);
    const videoSenderRef = useRef<RTCRtpSender | null>(null);
    const signalingRef = useRef<LiveInterviewSignalingClient | null>(null);

    const onEventRef = useRef(onEvent);
    onEventRef.current = onEvent;
    const onCallEndedRef = useRef(onCallEnded);
    onCallEndedRef.current = onCallEnded;

    const camEnabledRef = useRef(camEnabled);
    camEnabledRef.current = camEnabled;
    const micEnabledRef = useRef(micEnabled);
    micEnabledRef.current = micEnabled;

    // Acquire local camera + microphone when call is enabled.
    useEffect(() => {
        if (!enabled) {
            localStreamRef.current?.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
            setLocalStream(null);
            setMediaError(null);
            return;
        }

        let cancelled = false;
        setMediaError(null);

        const acquire = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setMediaError("Browser does not support camera/microphone access.");
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true,
                });
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                stream.getVideoTracks().forEach((t) => {
                    t.enabled = camEnabledRef.current;
                });
                stream.getAudioTracks().forEach((t) => {
                    t.enabled = micEnabledRef.current;
                });
                localStreamRef.current = stream;
                setLocalStream(stream);
            } catch {
                try {
                    const audioOnly = await navigator.mediaDevices.getUserMedia({
                        video: false,
                        audio: true,
                    });
                    if (cancelled) {
                        audioOnly.getTracks().forEach((t) => t.stop());
                        return;
                    }
                    audioOnly.getAudioTracks().forEach((t) => {
                        t.enabled = micEnabledRef.current;
                    });
                    localStreamRef.current = audioOnly;
                    setLocalStream(audioOnly);
                    setCamEnabled(false);
                    setMediaError("Camera unavailable; connected with microphone only.");
                } catch {
                    setMediaError("Cannot access camera/microphone. Check browser permissions.");
                }
            }
        };

        void acquire();

        return () => {
            cancelled = true;
            localStreamRef.current?.getTracks().forEach((t) => t.stop());
            localStreamRef.current = null;
            setLocalStream(null);
        };
    }, [enabled]);

    // Sync camEnabled / micEnabled to active tracks and notify peer.
    useEffect(() => {
        const stream = localStreamRef.current;
        if (stream) {
            stream.getVideoTracks().forEach((t) => {
                t.enabled = camEnabled;
            });
            stream.getAudioTracks().forEach((t) => {
                t.enabled = micEnabled;
            });
        }
        signalingRef.current?.send({
            type: "media-state",
            payload: { camEnabled, micEnabled },
        });
    }, [camEnabled, micEnabled]);

    // Attach local tracks if stream finishes initializing after PeerConnection.
    useEffect(() => {
        const audioTrack = localStream?.getAudioTracks()[0] ?? null;
        const videoTrack = localStream?.getVideoTracks()[0] ?? null;
        void audioSenderRef.current?.replaceTrack(audioTrack).catch(() => undefined);
        void videoSenderRef.current?.replaceTrack(videoTrack).catch(() => undefined);
    }, [localStream]);

    useEffect(() => {
        if (!enabled || !sessionId || !participantId) {
            setStatus("off");
            setRemoteStream(null);
            return;
        }

        let pc: RTCPeerConnection | null = null;
        let pendingIce: RTCIceCandidateInit[] = [];
        let disconnectTimer: number | undefined;
        let inboundStream: MediaStream | null = null;

        const closePeer = () => {
            window.clearTimeout(disconnectTimer);
            pc?.close();
            pc = null;
            pendingIce = [];
            inboundStream = null;
            audioSenderRef.current = null;
            videoSenderRef.current = null;
            setRemoteStream(null);
        };

        const createPeer = (signaling: LiveInterviewSignalingClient) => {
            closePeer();

            const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
            pc = peer;
            inboundStream = new MediaStream();

            peer.onicecandidate = ({ candidate }) => {
                if (candidate) {
                    signaling.send({
                        type: "ice",
                        payload: candidate.toJSON(),
                    });
                }
            };

            peer.ontrack = (event) => {
                if (pc !== peer || !inboundStream) return;
                if (!inboundStream.getTracks().some((t) => t.id === event.track.id)) {
                    inboundStream.addTrack(event.track);
                }
                setRemoteStream(new MediaStream(inboundStream.getTracks()));
                setStatus("live");
            };

            peer.onconnectionstatechange = () => {
                if (pc !== peer) return;
                window.clearTimeout(disconnectTimer);
                if (peer.connectionState === "connected") {
                    setStatus("live");
                } else if (peer.connectionState === "disconnected") {
                    disconnectTimer = window.setTimeout(() => signaling.restart(), 4000);
                } else if (peer.connectionState === "failed") {
                    setStatus("waiting");
                    signaling.restart();
                }
            };

            return peer;
        };

        const attachLocalSenders = async (peer: RTCPeerConnection, isOfferer: boolean) => {
            const currentStream = localStreamRef.current;
            const audioTrack = currentStream?.getAudioTracks()[0] ?? null;
            const videoTrack = currentStream?.getVideoTracks()[0] ?? null;

            if (isOfferer) {
                const audioTx = peer.addTransceiver("audio", { direction: "sendrecv" });
                const videoTx = peer.addTransceiver("video", { direction: "sendrecv" });
                preferVp8(videoTx);
                audioSenderRef.current = audioTx.sender;
                videoSenderRef.current = videoTx.sender;
                await audioTx.sender.replaceTrack(audioTrack);
                await videoTx.sender.replaceTrack(videoTrack);
            } else {
                const transceivers = peer.getTransceivers();
                const audioTx = transceivers.find(
                    (t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio",
                );
                const videoTx = transceivers.find(
                    (t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video",
                );
                if (audioTx) {
                    audioTx.direction = "sendrecv";
                    audioSenderRef.current = audioTx.sender;
                    await audioTx.sender.replaceTrack(audioTrack);
                }
                if (videoTx) {
                    videoTx.direction = "sendrecv";
                    preferVp8(videoTx);
                    videoSenderRef.current = videoTx.sender;
                    await videoTx.sender.replaceTrack(videoTrack);
                }
            }
        };

        const signaling = connectLiveInterviewSignaling({
            sessionId,
            participantId,
            role,
            onState: (state) => {
                if (state === "open") setStatus("waiting");
                else if (state === "connecting") setStatus("connecting");
                else if (state === "denied") setStatus("error");
                else {
                    closePeer();
                    setStatus("waiting");
                }
            },
            onMessage: async (message) => {
                if (message.type === "peer-joined") {
                    signaling.send({
                        type: "media-state",
                        payload: {
                            camEnabled: camEnabledRef.current,
                            micEnabled: micEnabledRef.current,
                        },
                    });
                    onEventRef.current?.(message);
                    return;
                }

                if (message.type === "request-offer" && role === "STUDENT") {
                    const peer = createPeer(signaling);
                    await attachLocalSenders(peer, true);
                    const offer = await peer.createOffer();
                    await peer.setLocalDescription(offer);
                    signaling.send({
                        type: "offer",
                        payload: peer.localDescription ?? offer,
                    });
                    return;
                }

                if (message.type === "offer" && message.payload && role === "TEACHER") {
                    const peer = createPeer(signaling);
                    await peer.setRemoteDescription(
                        message.payload as RTCSessionDescriptionInit,
                    );
                    await attachLocalSenders(peer, false);
                    for (const candidate of pendingIce.splice(0)) {
                        await peer.addIceCandidate(candidate).catch(() => undefined);
                    }
                    const answer = await peer.createAnswer();
                    await peer.setLocalDescription(answer);
                    signaling.send({
                        type: "answer",
                        payload: peer.localDescription ?? answer,
                    });
                    return;
                }

                if (message.type === "answer" && pc && message.payload && role === "STUDENT") {
                    await pc.setRemoteDescription(
                        message.payload as RTCSessionDescriptionInit,
                    );
                    for (const candidate of pendingIce.splice(0)) {
                        await pc.addIceCandidate(candidate).catch(() => undefined);
                    }
                    return;
                }

                if (message.type === "ice" && message.payload) {
                    const candidate = message.payload as RTCIceCandidateInit;
                    if (pc?.remoteDescription) {
                        await pc.addIceCandidate(candidate).catch(() => undefined);
                    } else {
                        pendingIce.push(candidate);
                    }
                    return;
                }

                if (message.type === "peer-left") {
                    closePeer();
                    setStatus("waiting");
                    return;
                }

                if (message.type === "call-ended") {
                    closePeer();
                    setStatus("off");
                    const reason = (message.payload as { reason?: string } | undefined)?.reason;
                    onCallEndedRef.current?.(reason);
                    return;
                }

                if (message.type === "media-state" && message.payload) {
                    const state = message.payload as Partial<LiveRemoteMediaState>;
                    setRemoteMediaState({
                        camEnabled: state.camEnabled ?? true,
                        micEnabled: state.micEnabled ?? true,
                    });
                    return;
                }

                onEventRef.current?.(message);
            },
        });

        signalingRef.current = signaling;

        return () => {
            signalingRef.current = null;
            signaling.close();
            closePeer();
        };
    }, [sessionId, participantId, role, enabled]);

    const sendEvent = useCallback((type: string, payload?: unknown) => {
        signalingRef.current?.send({ type, payload });
    }, []);

    const reconnect = useCallback(() => {
        signalingRef.current?.restart();
    }, []);

    const toggleCam = useCallback(() => {
        setCamEnabled((prev) => !prev);
    }, []);

    const toggleMic = useCallback(() => {
        setMicEnabled((prev) => !prev);
    }, []);

    return {
        status,
        localStream,
        remoteStream,
        remoteMediaState,
        camEnabled,
        micEnabled,
        mediaError,
        setCamEnabled,
        setMicEnabled,
        toggleCam,
        toggleMic,
        reconnect,
        sendEvent,
    };
}
