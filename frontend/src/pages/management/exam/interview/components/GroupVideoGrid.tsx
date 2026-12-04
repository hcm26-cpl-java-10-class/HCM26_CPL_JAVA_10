import { useEffect, useRef } from "react";
import { CameraOff, MicOff, UserRound } from "lucide-react";
import type { GroupRemotePeer } from "@/hooks/useGroupInterviewRtc";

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

    useEffect(() => {
        const el = videoRef.current;
        if (!el) return;
        el.srcObject = stream;
        if (stream) void el.play().catch(() => undefined);
    }, [stream, camEnabled]);

    const hasVideo = Boolean(
        camEnabled &&
        stream &&
        stream.getVideoTracks().some((t) => t.readyState === "live"),
    );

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
                        {camEnabled ? <UserRound className="size-5" /> : <CameraOff className="size-4" />}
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

export function GroupVideoGrid({
    localStream,
    localCamEnabled,
    localMicEnabled,
    localLabel,
    remotePeers,
}: {
    localStream: MediaStream | null;
    localCamEnabled: boolean;
    localMicEnabled: boolean;
    localLabel: string;
    remotePeers: GroupRemotePeer[];
}) {
    const total = 1 + remotePeers.length;
    const gridClass =
        total <= 1
            ? "grid-cols-1"
            : total === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";

    return (
        <div className={`grid gap-3 p-3 ${gridClass}`}>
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
