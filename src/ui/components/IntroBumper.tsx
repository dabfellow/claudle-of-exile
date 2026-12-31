import { useCallback, useEffect, useRef, useState } from 'react';
import { INTRO_VIDEO_SRC, markIntroSeen, safeStorage } from '../../platform/intro';
import { setIntroPlaying } from '../music';

const FADE_START_S = 7.25;
const FADE_OUT_MS = 850;
const STALL_TIMEOUT_MS = 4000;
const MAX_PLAY_TIMEOUT_MS = 11000;

/**
 * Full-screen intro bumper played once on a visitor's first load into the title screen.
 * Starts muted for reliable browser autoplay, with subtle Sound and Skip controls.
 */
export function IntroBumper({ onDone }: { onDone: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const leavingRef = useRef(false);
  const startedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [muted, setMuted] = useState(true);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const finish = useCallback(
    (seen: boolean, immediate = false) => {
      if (doneRef.current) return;
      if (seen) markIntroSeen(safeStorage());
      if (immediate) {
        doneRef.current = true;
        clearTimers();
        setIntroPlaying(false);
        onDone();
        return;
      }
      if (leavingRef.current) return;
      leavingRef.current = true;
      setLeaving(true);
      setIntroPlaying(false);
      timersRef.current.push(
        window.setTimeout(() => {
          if (doneRef.current) return;
          doneRef.current = true;
          clearTimers();
          onDone();
        }, FADE_OUT_MS),
      );
    },
    [clearTimers, onDone],
  );

  useEffect(() => {
    setIntroPlaying(true);
    const video = videoRef.current;
    if (video) {
      // Set on the DOM property explicitly so Safari/Chrome honor muted autoplay on initial mount.
      video.muted = true;
      video.volume = 0.75;
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => finish(false, true));
      }
    }

    // Never leave a player stuck on black if the video stalls or fails to start.
    timersRef.current.push(
      window.setTimeout(() => {
        if (!startedRef.current) finish(false, true);
      }, STALL_TIMEOUT_MS),
    );

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(true);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimers();
      setIntroPlaying(false);
    };
  }, [clearTimers, finish]);

  const handlePlaying = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    markIntroSeen(safeStorage());
    clearTimers();
    timersRef.current.push(window.setTimeout(() => finish(true), MAX_PLAY_TIMEOUT_MS));
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (video && video.currentTime >= FADE_START_S) {
      finish(true);
    }
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    video.volume = 0.75;
    setMuted(nextMuted);
    if (!nextMuted && video.paused) void video.play().catch(() => undefined);
  };

  return (
    <div
      className={`intro-bumper ${leaving ? 'leaving' : ''}`}
      role="region"
      aria-label="The Final Exile intro"
    >
      <video
        ref={videoRef}
        className="intro-bumper-video"
        src={INTRO_VIDEO_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        onPlaying={handlePlaying}
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => finish(true)}
        onError={() => finish(false, true)}
      />
      <div className="intro-bumper-controls">
        <button
          type="button"
          className="intro-bumper-btn"
          onClick={toggleSound}
          aria-pressed={!muted}
        >
          {muted ? 'Sound on' : 'Mute'}
        </button>
        <button
          type="button"
          className="intro-bumper-btn primary"
          onClick={() => finish(true)}
        >
          Skip ›
        </button>
      </div>
    </div>
  );
}
