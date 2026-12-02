import { useEffect, useRef, useState } from "react";
import { CameraOff, MicOff, Radio, UserRound, Video } from "lucide-react";
import type { GroupRemotePeer } from "@/hooks/useGroupInterviewRtc";

function useHasLiveVideo(stream: MediaStream | null, camEnabled: boolean): boolean {
    const [, setTrackTick] = useState(0);

    useEffect(() => {
        if (!stream) return;
        const bump = () => setTrackTick((t) => t + 1);
        const tracks = stream.getVideoTracks();
        tracks.forEach((track) => {
            track.addEventListener?.("mute", bump);
            track.addEventListener?.("unmute", bump);
            track.addEventListener?.("ended", bump);
        });
        stream.addEventListener?.("addtrack", bump);
        stream.addEventListener?.("removetrack", bump);
        return () => {
            tracks.forEach((track) => {
                track.removeEventListener?.("mute", bump);
                track.removeEventListener?.("unmute", bump);
                track.removeEventListener?.("ended", bump);
            });
            stream.removeEventListener?.("addtrack", bump);
            stream.removeEventListener?.("removetrack", bump);
        };
    }, [stream]);

    return Boolean(
        camEnabled &&
            stream &&
            stream
                .getVideoTracks()
                .some((track) => track.readyState === "live" && !track.muted),
    );
}

function VideoTile({
    stream,
    label,
    subtitle,
    muted,
    camEnabled,
    micEnabled,
}: {
    stream: MediaStream | null;
    label: string;
    subtitle?: string;
    muted?: boolean;
    camEnabled: boolean;
    micEnabled: boolean;
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const hasVideo = useHasLiveVideo(stream, camEnabled);

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        el.srcObject = stream;
        if (stream) void el.play().catch(() => undefined);
    }, [stream, hasVideo]);

    return (
        <div className="relative aspect-video overflow-hidden rounded-lg border border-white/15 bg-slate-900">
            <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={muted}
                className={`h-full w-full object-cover ${hasVideo ? "" : "hidden"}`}
            />
            {!hasVideo && (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center text-slate-300">
                    <div className="flex size-10 items-center justify-center rounded-full border border-white/15 bg-slate-800">
                        {camEnabled ? (
                            <UserRound className="size-5" />
                        ) : (
                            <CameraOff className="size-4" />
                        )}
                    </div>
                    <span className="truncate text-xs font-medium">{label}</span>
                    {subtitle && (
                        <span className="text-[11px] text-slate-400">{subtitle}</span>
                    )}
                </div>
            )}

            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                <span className="truncate rounded bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
                    {label}
                </span>
                {!micEnabled && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-600/85 px-1.5 py-0.5 text-[10px] text-white">
                        <MicOff className="size-3" />
                        Muted
                    </span>
                )}
            </div>
        </div>
    );
}

/**
 * Adaptive video stage:
 * - For 1–2 participants (<= 1 remote peer), shows a large spotlight stage + small local PiP corner.
 * - As soon as a 3rd participant joins (>= 2 remote peers), switches to an equal multi-tile grid.
 */
export function GroupVideoGrid({
    localStream,
    localCamEnabled,
    localMicEnabled,
    localLabel,
    remotePeers,
    statusLabel = "Live",
    waitingTitle = "Waiting for participants",
    waitingSubtitle = "Video and audio will stream automatically once another participant joins.",
}: {
    localStream: MediaStream | null;
    localCamEnabled: boolean;
    localMicEnabled: boolean;
    localLabel: string;
    remotePeers: GroupRemotePeer[];
    statusLabel?: string;
    waitingTitle?: string;
    waitingSubtitle?: string;
}) {
    const spotlightPeer = remotePeers.length === 1 ? remotePeers[0] : null;
    const spotlightVideoRef = useRef<HTMLVideoElement | null>(null);
    const pipVideoRef = useRef<HTMLVideoElement | null>(null);

    const hasSpotlightVideo = useHasLiveVideo(
        spotlightPeer?.stream ?? null,
        spotlightPeer?.camEnabled ?? false,
    );
    const hasLocalVideo = useHasLiveVideo(localStream, localCamEnabled);

    useEffect(() => {
        if (remotePeers.length > 1) return;
        const el = spotlightVideoRef.current;
        if (!el) return;
        el.srcObject = spotlightPeer?.stream ?? null;
        if (spotlightPeer?.stream) void el.play().catch(() => undefined);
    }, [remotePeers.length, spotlightPeer?.stream, hasSpotlightVideo]);

    useEffect(() => {
        if (remotePeers.length > 1) return;
        const el = pipVideoRef.current;
        if (!el) return;
        el.srcObject = localStream;
        if (localStream) void el.play().catch(() => undefined);
    }, [remotePeers.length, localStream, hasLocalVideo]);

    // 3 or more people in call -> equal-sized tiles grid
    if (remotePeers.length >= 2) {
        return (
            <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
                <VideoTile
                    stream={localStream}
                    label={localLabel}
                    subtitle="You"
                    muted
                    camEnabled={localCamEnabled}
                    micEnabled={localMicEnabled}
                />
                {remotePeers.map((peer) => (
                    <VideoTile
                        key={peer.peerKey}
                        stream={peer.stream}
                        label={peer.displayName || peer.peerKey}
                        subtitle={peer.role === "TEACHER" ? "Host (Teacher)" : "Student"}
                        camEnabled={peer.camEnabled}
                        micEnabled={peer.micEnabled}
                    />
                ))}
            </div>
        );
    }

    // 1–2 people in call -> Spotlight main view + small Picture-in-Picture corner
    return (
        <div className="relative aspect-video w-full bg-slate-950">
            <video
                ref={spotlightVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full object-cover ${spotlightPeer && hasSpotlightVideo ? "" : "hidden"}`}
            />

            {(!spotlightPeer || !hasSpotlightVideo) && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/85 p-6 text-center">
                    <div className="flex size-12 items-center justify-center rounded-full border border-white/15 bg-slate-800">
                        {spotlightPeer && !spotlightPeer.camEnabled ? (
                            <CameraOff className="size-6 text-slate-300" />
                        ) : (
                            <Video className="size-6 text-slate-400" />
                        )}
                    </div>
                    <p className="text-sm font-semibold text-slate-100">
                        {spotlightPeer
                            ? `${spotlightPeer.displayName || spotlightPeer.peerKey} — ${
                                  spotlightPeer.camEnabled ? statusLabel : "Camera Off"
                              }`
                            : waitingTitle}
                    </p>
                    <p className="max-w-md text-xs text-slate-400">
                        {spotlightPeer
                            ? spotlightPeer.role === "TEACHER"
                                ? "Host (Teacher)"
                                : "Connected in live call"
                            : waitingSubtitle}
                    </p>
                </div>
            )}

            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white">
                    <Radio className="size-3" />
                    {spotlightPeer
                        ? `${spotlightPeer.displayName || spotlightPeer.peerKey} · ${statusLabel}`
                        : statusLabel}
                </span>
                {spotlightPeer && !spotlightPeer.micEnabled && (
                    <span className="inline-flex items-center gap-1 rounded bg-red-600/85 px-2 py-1 text-[11px] text-white">
                        <MicOff className="size-3" />
                        Muted
                    </span>
                )}
            </div>

            <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-lg border border-white/20 bg-slate-900 shadow-lg">
                {hasLocalVideo ? (
                    <video
                        ref={pipVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                    />
                ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
                        <CameraOff className="size-4" />
                        <span>{localCamEnabled ? "Camera starting..." : "Your Cam Off"}</span>
                    </div>
                )}
                <div className="absolute left-1.5 right-1.5 top-1.5 flex items-center justify-between gap-1">
                    <span className="truncate rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-white">
                        {localLabel}
                    </span>
                    {!localMicEnabled && (
                        <span className="inline-flex items-center rounded bg-red-600/85 px-1 py-0.5 text-[10px] text-white">
                            <MicOff className="size-2.5" />
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
