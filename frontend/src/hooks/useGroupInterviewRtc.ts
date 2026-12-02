import { useCallback, useEffect, useRef, useState } from "react";
import {
    ICE_SERVERS,
    connectGroupInterviewSignaling,
    preferVp8,
    type GroupPeerDescriptor,
    type GroupSignalingClient,
} from "@/lib/live-interview-group-rtc";

export type GroupRtcStatus = "off" | "connecting" | "waiting" | "live" | "error";

export interface GroupRemotePeer {
    peerKey: string;
    role: "TEACHER" | "STUDENT";
    userId: number;
    participantId?: number | null;
    displayName: string;
    stream: MediaStream | null;
    camEnabled: boolean;
    micEnabled: boolean;
}

export interface UseGroupInterviewRtcOptions {
    sessionId: number | null | undefined;
    enabled?: boolean;
    initialCamEnabled?: boolean;
    initialMicEnabled?: boolean;
    onCallEnded?: (reason?: string) => void;
}

interface PeerConnectionRecord {
    pc: RTCPeerConnection;
    inboundStream: MediaStream;
    audioSender: RTCRtpSender | null;
    videoSender: RTCRtpSender | null;
    pendingIce: RTCIceCandidateInit[];
}

export function useGroupInterviewRtc({
    sessionId,
    enabled = true,
    initialCamEnabled = true,
    initialMicEnabled = true,
    onCallEnded,
}: UseGroupInterviewRtcOptions) {
    const [status, setStatus] = useState<GroupRtcStatus>("off");
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [remotePeers, setRemotePeers] = useState<GroupRemotePeer[]>([]);
    const [camEnabled, setCamEnabled] = useState(initialCamEnabled);
    const [micEnabled, setMicEnabled] = useState(initialMicEnabled);
    const [mediaError, setMediaError] = useState<string | null>(null);

    const localStreamRef = useRef<MediaStream | null>(null);
    const signalingRef = useRef<GroupSignalingClient | null>(null);
    const connectionsRef = useRef<Map<string, PeerConnectionRecord>>(new Map());
    const camEnabledRef = useRef(camEnabled);
    camEnabledRef.current = camEnabled;
    const micEnabledRef = useRef(micEnabled);
    micEnabledRef.current = micEnabled;
    const onCallEndedRef = useRef(onCallEnded);
    onCallEndedRef.current = onCallEnded;

    // Acquire local cam + mic when group meeting is active.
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
                    setMediaError("Camera unavailable; connected to group call with microphone only.");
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

    // Sync cam/mic changes to all active group peer senders and broadcast media state.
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

    useEffect(() => {
        const audioTrack = localStream?.getAudioTracks()[0] ?? null;
        const videoTrack = localStream?.getVideoTracks()[0] ?? null;
        connectionsRef.current.forEach((rec) => {
            void rec.audioSender?.replaceTrack(audioTrack).catch(() => undefined);
            void rec.videoSender?.replaceTrack(videoTrack).catch(() => undefined);
        });
        if (localStream) {
            signalingRef.current?.send({
                type: "media-state",
                payload: {
                    camEnabled: camEnabledRef.current,
                    micEnabled: micEnabledRef.current,
                },
            });
        }
    }, [localStream]);

    useEffect(() => {
        if (!enabled || !sessionId) {
            setStatus("off");
            setRemotePeers([]);
            return;
        }

        let selfPeerKey = "";
        const peerMap = connectionsRef.current;

        const closeOne = (peerKey: string) => {
            const rec = peerMap.get(peerKey);
            if (!rec) return;
            rec.pc.close();
            peerMap.delete(peerKey);
        };

        const closeAll = () => {
            Array.from(peerMap.keys()).forEach(closeOne);
            setRemotePeers([]);
        };

        const upsertRemotePeer = (
            desc: Partial<GroupPeerDescriptor> & { peerKey: string },
            patch: Partial<GroupRemotePeer>,
        ) => {
            setRemotePeers((prev) => {
                const idx = prev.findIndex((p) => p.peerKey === desc.peerKey);
                if (idx === -1) {
                    return [
                        ...prev,
                        {
                            peerKey: desc.peerKey,
                            role: desc.role ?? (desc.peerKey.startsWith("TEACHER:") ? "TEACHER" : "STUDENT"),
                            userId: desc.userId ?? 0,
                            participantId: desc.participantId ?? null,
                            displayName: desc.displayName ?? desc.peerKey,
                            stream: null,
                            camEnabled: true,
                            micEnabled: true,
                            ...patch,
                        },
                    ];
                }
                const next = [...prev];
                next[idx] = { ...next[idx], ...patch };
                return next;
            });
        };

        const createPeerConnection = (
            targetPeerKey: string,
            signaling: GroupSignalingClient,
            desc?: Partial<GroupPeerDescriptor>,
        ) => {
            closeOne(targetPeerKey);
            const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
            const inboundStream = new MediaStream();
            const record: PeerConnectionRecord = {
                pc,
                inboundStream,
                audioSender: null,
                videoSender: null,
                pendingIce: [],
            };
            peerMap.set(targetPeerKey, record);
            upsertRemotePeer({ peerKey: targetPeerKey, ...desc }, {});

            pc.onicecandidate = ({ candidate }) => {
                if (candidate) {
                    signaling.send({
                        type: "ice",
                        to: targetPeerKey,
                        payload: candidate.toJSON(),
                    });
                }
            };

            pc.ontrack = (event) => {
                if (peerMap.get(targetPeerKey)?.pc !== pc) return;
                if (!record.inboundStream.getTracks().some((t) => t.id === event.track.id)) {
                    record.inboundStream.addTrack(event.track);
                }
                upsertRemotePeer(
                    { peerKey: targetPeerKey, ...desc },
                    { stream: new MediaStream(record.inboundStream.getTracks()) },
                );
                setStatus("live");
            };

            pc.onconnectionstatechange = () => {
                if (peerMap.get(targetPeerKey)?.pc !== pc) return;
                if (pc.connectionState === "connected") {
                    setStatus("live");
                }
            };

            return record;
        };

        const attachTracks = async (record: PeerConnectionRecord, isOfferer: boolean) => {
            const currentStream = localStreamRef.current;
            const audioTrack = currentStream?.getAudioTracks()[0] ?? null;
            const videoTrack = currentStream?.getVideoTracks()[0] ?? null;

            if (isOfferer) {
                const audioTx = record.pc.addTransceiver("audio", { direction: "sendrecv" });
                const videoTx = record.pc.addTransceiver("video", { direction: "sendrecv" });
                preferVp8(videoTx);
                record.audioSender = audioTx.sender;
                record.videoSender = videoTx.sender;
                await audioTx.sender.replaceTrack(audioTrack);
                await videoTx.sender.replaceTrack(videoTrack);
            } else {
                const txs = record.pc.getTransceivers();
                const audioTx = txs.find(
                    (t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio",
                );
                const videoTx = txs.find(
                    (t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video",
                );
                if (audioTx) {
                    audioTx.direction = "sendrecv";
                    record.audioSender = audioTx.sender;
                    await audioTx.sender.replaceTrack(audioTrack);
                }
                if (videoTx) {
                    videoTx.direction = "sendrecv";
                    preferVp8(videoTx);
                    record.videoSender = videoTx.sender;
                    await videoTx.sender.replaceTrack(videoTrack);
                }
            }
        };

        const initiateToPeer = async (
            peer: GroupPeerDescriptor,
            signaling: GroupSignalingClient,
        ) => {
            const record = createPeerConnection(peer.peerKey, signaling, peer);
            await attachTracks(record, true);
            const offer = await record.pc.createOffer();
            await record.pc.setLocalDescription(offer);
            signaling.send({
                type: "offer",
                to: peer.peerKey,
                payload: record.pc.localDescription ?? offer,
            });
        };

        const signaling = connectGroupInterviewSignaling({
            sessionId,
            onState: (state) => {
                if (state === "open") setStatus("waiting");
                else if (state === "connecting") setStatus("connecting");
                else if (state === "denied") setStatus("error");
                else {
                    closeAll();
                    setStatus("waiting");
                }
            },
            onMessage: async (message) => {
                if (message.type === "room-peers") {
                    selfPeerKey = message.selfPeerKey ?? "";
                    const peers = (message.payload as GroupPeerDescriptor[] | undefined) ?? [];
                    signaling.send({
                        type: "media-state",
                        payload: {
                            camEnabled: camEnabledRef.current,
                            micEnabled: micEnabledRef.current,
                        },
                    });
                    for (const p of peers) {
                        upsertRemotePeer(p, {});
                        if (selfPeerKey && selfPeerKey < p.peerKey) {
                            await initiateToPeer(p, signaling);
                        }
                    }
                    if (peers.length > 0) setStatus("live");
                    return;
                }

                if (message.type === "peer-joined" && message.payload) {
                    const peer = message.payload as GroupPeerDescriptor;
                    upsertRemotePeer(peer, {});
                    signaling.send({
                        type: "media-state",
                        to: peer.peerKey,
                        payload: {
                            camEnabled: camEnabledRef.current,
                            micEnabled: micEnabledRef.current,
                        },
                    });
                    if (selfPeerKey && selfPeerKey < peer.peerKey) {
                        await initiateToPeer(peer, signaling);
                    }
                    setStatus("live");
                    return;
                }

                if (message.type === "offer" && message.from && message.payload) {
                    const from = message.from;
                    const record = createPeerConnection(from, signaling);
                    await record.pc.setRemoteDescription(
                        message.payload as RTCSessionDescriptionInit,
                    );
                    await attachTracks(record, false);
                    for (const candidate of record.pendingIce.splice(0)) {
                        await record.pc.addIceCandidate(candidate).catch(() => undefined);
                    }
                    const answer = await record.pc.createAnswer();
                    await record.pc.setLocalDescription(answer);
                    signaling.send({
                        type: "answer",
                        to: from,
                        payload: record.pc.localDescription ?? answer,
                    });
                    return;
                }

                if (message.type === "answer" && message.from && message.payload) {
                    const rec = peerMap.get(message.from);
                    if (!rec) return;
                    await rec.pc.setRemoteDescription(
                        message.payload as RTCSessionDescriptionInit,
                    );
                    for (const candidate of rec.pendingIce.splice(0)) {
                        await rec.pc.addIceCandidate(candidate).catch(() => undefined);
                    }
                    return;
                }

                if (message.type === "ice" && message.from && message.payload) {
                    const rec = peerMap.get(message.from);
                    if (!rec) return;
                    const candidate = message.payload as RTCIceCandidateInit;
                    if (rec.pc.remoteDescription) {
                        await rec.pc.addIceCandidate(candidate).catch(() => undefined);
                    } else {
                        rec.pendingIce.push(candidate);
                    }
                    return;
                }

                if (message.type === "media-state" && message.from && message.payload) {
                    const state = message.payload as { camEnabled?: boolean; micEnabled?: boolean };
                    upsertRemotePeer(
                        { peerKey: message.from },
                        {
                            camEnabled: state.camEnabled ?? true,
                            micEnabled: state.micEnabled ?? true,
                        },
                    );
                    return;
                }

                if (message.type === "peer-left" && message.from) {
                    closeOne(message.from);
                    setRemotePeers((prev) => prev.filter((p) => p.peerKey !== message.from));
                    return;
                }

                if (message.type === "call-ended") {
                    closeAll();
                    setStatus("off");
                    const reason = (message.payload as { reason?: string } | undefined)?.reason;
                    onCallEndedRef.current?.(reason);
                }
            },
        });

        signalingRef.current = signaling;

        return () => {
            signalingRef.current = null;
            signaling.close();
            closeAll();
        };
    }, [sessionId, enabled]);

    const toggleCam = useCallback(() => setCamEnabled((p) => !p), []);
    const toggleMic = useCallback(() => setMicEnabled((p) => !p), []);
    const reconnect = useCallback(() => signalingRef.current?.restart(), []);

    return {
        status,
        localStream,
        remotePeers,
        camEnabled,
        micEnabled,
        mediaError,
        toggleCam,
        toggleMic,
        reconnect,
    };
}
