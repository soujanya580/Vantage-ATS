'use client';

import dynamic from 'next/dynamic';
import { Component, Suspense, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

interface BuddyRobotProps {
  onWaveFinished?: () => void;
  compact?: boolean;
  isSpeaking?: boolean;
}

function BuddyRobotPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none w-full flex items-center justify-center select-none ${
        compact ? 'h-52 md:h-64' : 'h-64 md:h-80'
      }`}
    >
      <div className="relative flex flex-col items-center justify-center opacity-70">
        {/* Robot head silhouette */}
        <div className="relative w-28 h-20 rounded-3xl bg-slate-200/15 border border-teal-400/25 flex items-center justify-center">
          <div className="w-20 h-12 rounded-2xl bg-slate-950/70 border border-cyan-400/20 flex items-center justify-around px-3">
            <span className="w-3.5 h-1.5 rounded-full bg-teal-400/45" />
            <span className="w-3.5 h-1.5 rounded-full bg-teal-400/45" />
          </div>
          <div className="absolute -left-2.5 top-6 w-3 h-7 rounded-full bg-sky-400/25" />
          <div className="absolute -right-2.5 top-6 w-3 h-7 rounded-full bg-sky-400/25" />
        </div>
        {/* Neck */}
        <div className="w-7 h-2.5 bg-slate-700/40 rounded-sm" />
        {/* Torso & arms silhouette */}
        <div className="relative flex items-start justify-center">
          <div className="w-4 h-12 rounded-full bg-slate-200/15 -mr-1 mt-1 rotate-12" />
          <div className="w-20 h-16 rounded-[1.4rem] bg-slate-200/15 border border-sky-400/20 flex items-center justify-center">
            <span className="w-4 h-4 rounded-full bg-sky-400/35" />
          </div>
          <div className="w-4 h-12 rounded-full bg-slate-200/15 -ml-1 mt-1 -rotate-12" />
        </div>
      </div>
    </div>
  );
}

const BuddyRobot3DCanvas = dynamic(
  () => import('./BuddyRobot3D').then((m) => m.BuddyRobot3D),
  {
    ssr: false,
    loading: () => <BuddyRobotPlaceholder />,
  }
);

class Buddy3DErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function BuddyRobot({
  onWaveFinished,
  compact = false,
  isSpeaking = false,
}: BuddyRobotProps) {
  const [webglFailed, setWebglFailed] = useState(false);
  const onWaveFinishedRef = useRef(onWaveFinished);
  onWaveFinishedRef.current = onWaveFinished;

  const handleWaveFinished = useCallback(() => {
    onWaveFinishedRef.current?.();
  }, []);

  const handleWebglFailure = useCallback(() => {
    setWebglFailed(true);
    onWaveFinishedRef.current?.();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const canvas = document.createElement('canvas');
      const supported = Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
      if (!supported) {
        setWebglFailed(true);
        onWaveFinishedRef.current?.();
      }
    } catch {
      setWebglFailed(true);
      onWaveFinishedRef.current?.();
    }
  }, []);

  const placeholder = <BuddyRobotPlaceholder compact={compact} />;

  return (
    <div
      className={`pointer-events-none relative w-full ${
        compact ? 'h-52 md:h-64' : 'h-64 md:h-80'
      }`}
    >
      {webglFailed ? (
        placeholder
      ) : (
        <Buddy3DErrorBoundary fallback={placeholder} onError={handleWebglFailure}>
          <Suspense fallback={placeholder}>
            <BuddyRobot3DCanvas
              compact={compact}
              isSpeaking={isSpeaking}
              onWaveFinished={handleWaveFinished}
              onError={handleWebglFailure}
            />
          </Suspense>
        </Buddy3DErrorBoundary>
      )}
    </div>
  );
}
