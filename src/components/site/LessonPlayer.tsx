import { useEffect, useRef, useState } from "react";
import { ExternalLink, SkipForward, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ytPromise: Promise<any> | null = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadYouTubeApi(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytPromise;
}

type Props = {
  videoId: string;
  startAt?: number;
  autoplay?: boolean;
  /** Called about every 15s while playing, and on pause/end/leave. */
  onWatchTick: (info: { delta: number; position: number; duration: number }) => void;
  /** Called once when the student reaches 90% or the video ends. */
  onComplete: () => void;
  onEnded: () => void;
  onSkip?: () => void;
};

export function LessonPlayer({ videoId, startAt = 0, autoplay = false, onWatchTick, onComplete, onEnded, onSkip }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const cb = useRef({ onWatchTick, onComplete, onEnded });
  cb.current = { onWatchTick, onComplete, onEnded };
  const initial = useRef({ startAt, autoplay });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let player: any = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let pending = 0;
    let lastTick = 0;
    let lastPos = 0;
    let lastDur = 0;
    let completeFired = false;

    const mount = document.createElement("div");
    host.appendChild(mount);

    const readPlayer = () => {
      try {
        lastPos = player?.getCurrentTime?.() ?? lastPos;
        lastDur = player?.getDuration?.() ?? lastDur;
      } catch {
        /* player already destroyed */
      }
    };
    const flush = () => {
      if (pending >= 1) {
        cb.current.onWatchTick({ delta: Math.round(pending), position: lastPos, duration: lastDur });
        pending = 0;
      }
    };
    const fireComplete = () => {
      if (completeFired) return;
      completeFired = true;
      cb.current.onComplete();
    };
    const tick = () => {
      const now = Date.now();
      pending += (now - lastTick) / 1000;
      lastTick = now;
      readPlayer();
      if (lastDur > 30 && lastPos / lastDur >= 0.9) fireComplete();
      if (pending >= 15) flush();
    };
    const start = () => {
      if (timer) return;
      lastTick = Date.now();
      timer = setInterval(tick, 1000);
    };
    const stop = () => {
      if (!timer) return;
      tick();
      clearInterval(timer);
      timer = null;
      flush();
    };

    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      player = new YT.Player(mount, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          start: Math.floor(initial.current.startAt),
          autoplay: initial.current.autoplay ? 1 : 0,
        },
        events: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onStateChange: (e: any) => {
            const S = YT.PlayerState;
            if (e.data === S.PLAYING) start();
            else if (e.data === S.PAUSED) stop();
            else if (e.data === S.ENDED) {
              stop();
              fireComplete();
              cb.current.onEnded();
            }
          },
          onError: () => {
            if (!cancelled) setUnavailable(true);
          },
        },
      });
    });

    return () => {
      stop();
      cancelled = true;
      try {
        player?.destroy?.();
      } catch {
        /* ignore */
      }
      host.replaceChildren();
    };
  }, [videoId]);

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="h-full w-full [&_iframe]:h-full [&_iframe]:w-full" />
      {unavailable && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/95 p-6 text-center">
          <VideoOff className="h-8 w-8 text-muted-foreground" />
          <div className="font-display text-lg font-semibold">This video can't be played here</div>
          <p className="max-w-sm text-sm text-muted-foreground">
            It may have been removed or the owner disabled embedding. You can try it on YouTube or skip to the next lesson.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={`https://www.youtube.com/watch?v=${videoId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-2 text-sm hover:border-primary/60 hover:text-primary"
            >
              <ExternalLink className="h-4 w-4" /> Open on YouTube
            </a>
            {onSkip && (
              <Button variant="hero" size="sm" onClick={onSkip}>
                <SkipForward className="mr-1.5 h-4 w-4" /> Skip lesson
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}