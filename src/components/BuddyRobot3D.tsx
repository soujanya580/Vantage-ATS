'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

interface BuddyRobot3DProps {
  onWaveFinished?: () => void;
  onError?: () => void;
  compact?: boolean;
  isSpeaking?: boolean;
}

function hasWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

interface BuddySceneProps {
  onWaveFinished?: () => void;
  isSpeaking?: boolean;
  reducedMotion: boolean;
}

function BuddyMeshScene({
  onWaveFinished,
  isSpeaking = false,
  reducedMotion,
}: BuddySceneProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const waveArmRef = useRef<THREE.Group | null>(null);
  const idleArmRef = useRef<THREE.Group | null>(null);
  const smileLRef = useRef<THREE.Group | null>(null);
  const smileRRef = useRef<THREE.Group | null>(null);
  const chestCoreRef = useRef<THREE.Mesh | null>(null);
  const shadowRef = useRef<THREE.Mesh | null>(null);
  const voiceBarGroupRef = useRef<THREE.Group | null>(null);
  const voiceBar0Ref = useRef<THREE.Mesh | null>(null);
  const voiceBar1Ref = useRef<THREE.Mesh | null>(null);
  const voiceBar2Ref = useRef<THREE.Mesh | null>(null);

  const waveSignaledRef = useRef(reducedMotion);
  const onWaveFinishedRef = useRef(onWaveFinished);
  onWaveFinishedRef.current = onWaveFinished;
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;

  useEffect(() => {
    if (reducedMotion) {
      onWaveFinishedRef.current?.();
    }
  }, [reducedMotion]);

  const geometries = useMemo(() => {
    const headShell = new RoundedBoxGeometry(1.36, 0.96, 0.84, 8, 0.28);
    const visor = new RoundedBoxGeometry(1.06, 0.7, 0.12, 6, 0.16);
    const bezel = new RoundedBoxGeometry(1.11, 0.75, 0.06, 6, 0.18);
    const body = new THREE.CapsuleGeometry(0.42, 0.28, 18, 32);
    body.scale(1.06, 0.98, 0.9);
    const chestVest = new THREE.SphereGeometry(
      0.435,
      32,
      24,
      0,
      Math.PI * 2,
      Math.PI * 0.18,
      Math.PI * 0.44
    );
    chestVest.scale(1.06, 0.96, 0.91);
    return { headShell, visor, bezel, body, chestVest };
  }, []);

  useEffect(() => {
    return () => {
      geometries.headShell.dispose();
      geometries.visor.dispose();
      geometries.bezel.dispose();
      geometries.body.dispose();
      geometries.chestVest.dispose();
    };
  }, [geometries]);

  const materials = useMemo(() => {
    const whiteShell = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.08,
    });
    const skyBlue = new THREE.MeshStandardMaterial({
      color: 0x67b8ff,
      roughness: 0.25,
      metalness: 0.15,
    });
    const deeperBlue = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.28,
      metalness: 0.35,
    });
    const visor = new THREE.MeshStandardMaterial({
      color: 0x060b14,
      roughness: 0.12,
      metalness: 0.25,
    });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const chestCore = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    const joint = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.5,
    });
    const shadow = new THREE.MeshBasicMaterial({
      color: 0x04070c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    return {
      whiteShell,
      skyBlue,
      deeperBlue,
      visor,
      cyanGlow,
      chestCore,
      joint,
      shadow,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((state) => {
    const root = rootRef.current;
    const head = headRef.current;
    const waveArm = waveArmRef.current;
    const idleArm = idleArmRef.current;
    const smileL = smileLRef.current;
    const smileR = smileRRef.current;
    const chestCore = chestCoreRef.current;
    const shadow = shadowRef.current;
    const voiceBarGroup = voiceBarGroupRef.current;

    if (!root || !head || !waveArm || !idleArm || !smileL || !smileR) return;

    if (reducedMotion) {
      root.position.y = 0;
      root.rotation.y = 0.14;
      waveArm.rotation.z = -0.32;
      return;
    }

    const t = state.clock.getElapsedTime();
    const speakingNow = isSpeakingRef.current;

    // Gentle idle float & friendly angle toward viewer/cards
    root.position.y = Math.sin(t * 2.0) * 0.06;
    root.rotation.y = 0.12 + Math.sin(t * 0.8) * 0.08;
    if (shadow) {
      shadow.scale.setScalar(1 - Math.sin(t * 2.0) * 0.04);
    }

    if (voiceBarGroup) {
      voiceBarGroup.visible = speakingNow;
      if (speakingNow) {
        [voiceBar0Ref.current, voiceBar1Ref.current, voiceBar2Ref.current].forEach((bar, i) => {
          if (bar) {
            bar.scale.y = 0.8 + Math.abs(Math.sin(t * 14 + i * 1.35)) * 1.9;
          }
        });
      }
    }

    if (chestCore) {
      const pulse = speakingNow
        ? 1 + Math.sin(t * 9) * 0.16
        : 1 + Math.sin(t * 2.5) * 0.04;
      chestCore.scale.set(pulse, pulse, 0.48);
    }

    const speakGesture = speakingNow ? Math.sin(t * 5.2) * 0.09 : 0;
    idleArm.rotation.z = 0.28 + Math.sin(t * 1.8) * 0.04 + speakGesture;

    if (t < 0.7) {
      const p = THREE.MathUtils.smoothstep(t / 0.7, 0, 1);
      waveArm.rotation.z = THREE.MathUtils.lerp(-0.26, -2.35, p);
      head.rotation.z = THREE.MathUtils.lerp(0, 0.08, p);
      head.rotation.x = speakingNow ? Math.sin(t * 6) * 0.04 : 0;
    } else if (t < 2.8) {
      const wave = Math.sin((t - 0.7) * 9.5) * 0.3;
      waveArm.rotation.z = -2.35 + wave;
      head.rotation.z = 0.08 + Math.sin((t - 0.7) * 4.75) * 0.04;
      head.rotation.x = speakingNow ? Math.sin(t * 6) * 0.05 : 0;
    } else if (t < 3.4) {
      const p = THREE.MathUtils.smoothstep((t - 2.8) / 0.6, 0, 1);
      const restingWaveAngle = speakingNow ? -0.95 : -0.32;
      waveArm.rotation.z = THREE.MathUtils.lerp(-2.35, restingWaveAngle, p);
      head.rotation.z = THREE.MathUtils.lerp(0.08, 0, p);
      head.rotation.x = speakingNow ? Math.sin(t * 5.5) * 0.045 : 0;
      if (!waveSignaledRef.current) {
        waveSignaledRef.current = true;
        onWaveFinishedRef.current?.();
      }
    } else {
      if (!waveSignaledRef.current) {
        waveSignaledRef.current = true;
        onWaveFinishedRef.current?.();
      }
      const targetWaveIdle = speakingNow
        ? -1.15 + Math.sin(t * 5.0) * 0.16
        : -0.32 - Math.sin(t * 1.8) * 0.04;
      waveArm.rotation.z = THREE.MathUtils.lerp(waveArm.rotation.z, targetWaveIdle, 0.12);
      head.rotation.z =
        Math.sin(t * 0.9) * 0.03 + (speakingNow ? Math.sin(t * 3.1) * 0.04 : 0);
      head.rotation.x = speakingNow ? Math.sin(t * 5.5) * 0.055 : 0;

      const blinkCycle = (t - 3.4) % 4.2;
      const isBlinking = blinkCycle > 4.02;
      const eyeScaleY = isBlinking ? 0.18 : speakingNow ? 1.06 + Math.sin(t * 8) * 0.05 : 1;
      smileL.scale.y = eyeScaleY;
      smileR.scale.y = eyeScaleY;
    }
  });

  const cornerCoords: Array<{ x: number; y: number; sx: number; sy: number }> = [
    { x: -0.41, y: 0.24, sx: 1, sy: -1 },
    { x: 0.41, y: 0.24, sx: -1, sy: -1 },
    { x: -0.41, y: -0.24, sx: 1, sy: 1 },
    { x: 0.41, y: -0.24, sx: -1, sy: 1 },
  ];

  const bracketThickness = 0.018;
  const bracketLen = 0.095;
  const bracketDepth = 0.014;

  return (
    <>
      {/* Plain ambient, directional and point lights only — no Environment/HDR remote fetches */}
      <ambientLight intensity={0.9} color="#e2e8f0" />
      <directionalLight position={[3, 5, 4]} intensity={1.8} color="#fff8f0" />
      <directionalLight position={[-4, 1, 3]} intensity={0.9} color="#bae6fd" />
      <pointLight position={[-2.6, 2.2, -2.2]} intensity={3.2} color="#2dd4bf" />
      <pointLight position={[0, -0.4, 2.5]} intensity={1.4} color="#38bdf8" />

      {/* Soft contact shadow disc */}
      <mesh
        ref={shadowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.98, 0]}
        material={materials.shadow}
      >
        <circleGeometry args={[0.7, 32]} />
      </mesh>

      <group ref={rootRef}>
        {/* Head Group */}
        <group ref={headRef} position={[0, 0.72, 0]}>
          <mesh geometry={geometries.headShell} material={materials.whiteShell} />
          <mesh position={[0, 0, 0.365]} geometry={geometries.bezel} material={materials.skyBlue} />
          <mesh position={[0, 0, 0.385]} geometry={geometries.visor} material={materials.visor} />

          {/* Visor corner HUD brackets */}
          {cornerCoords.map(({ x, y, sx, sy }, idx) => (
            <group key={idx}>
              <mesh
                position={[x + sx * (bracketLen * 0.5 - bracketThickness * 0.5), y, 0.45]}
                material={materials.cyanGlow}
              >
                <boxGeometry args={[bracketLen, bracketThickness, bracketDepth]} />
              </mesh>
              <mesh
                position={[x, y + sy * (bracketLen * 0.5 - bracketThickness * 0.5), 0.45]}
                material={materials.cyanGlow}
              >
                <boxGeometry args={[bracketThickness, bracketLen, bracketDepth]} />
              </mesh>
            </group>
          ))}

          {/* Left Crescent Eye */}
          <group ref={smileLRef} position={[-0.19, 0.01, 0.452]}>
            <mesh material={materials.cyanGlow}>
              <torusGeometry args={[0.09, 0.024, 14, 28, Math.PI]} />
            </mesh>
            <mesh position={[-0.09, 0, 0]} material={materials.cyanGlow}>
              <sphereGeometry args={[0.024, 12, 12]} />
            </mesh>
            <mesh position={[0.09, 0, 0]} material={materials.cyanGlow}>
              <sphereGeometry args={[0.024, 12, 12]} />
            </mesh>
          </group>

          {/* Right Crescent Eye */}
          <group ref={smileRRef} position={[0.19, 0.01, 0.452]}>
            <mesh material={materials.cyanGlow}>
              <torusGeometry args={[0.09, 0.024, 14, 28, Math.PI]} />
            </mesh>
            <mesh position={[-0.09, 0, 0]} material={materials.cyanGlow}>
              <sphereGeometry args={[0.024, 12, 12]} />
            </mesh>
            <mesh position={[0.09, 0, 0]} material={materials.cyanGlow}>
              <sphereGeometry args={[0.024, 12, 12]} />
            </mesh>
          </group>

          {/* Voice equalizer bars */}
          <group ref={voiceBarGroupRef} position={[0, -0.165, 0.452]} visible={false}>
            <mesh ref={voiceBar0Ref} position={[-0.065, 0, 0]} material={materials.cyanGlow}>
              <capsuleGeometry args={[0.014, 0.028, 6, 12]} />
            </mesh>
            <mesh ref={voiceBar1Ref} position={[0, 0, 0]} material={materials.cyanGlow}>
              <capsuleGeometry args={[0.014, 0.028, 6, 12]} />
            </mesh>
            <mesh ref={voiceBar2Ref} position={[0.065, 0, 0]} material={materials.cyanGlow}>
              <capsuleGeometry args={[0.014, 0.028, 6, 12]} />
            </mesh>
          </group>

          {/* Left & Right Ear Mounts + Antennae */}
          {([-1, 1] as const).map((side) => (
            <group key={side} position={[side * 0.7, 0, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={materials.whiteShell}>
                <cylinderGeometry args={[0.145, 0.145, 0.06, 24]} />
              </mesh>
              <mesh
                position={[side * 0.03, 0, 0]}
                scale={[0.68, 1, 1]}
                material={materials.skyBlue}
              >
                <sphereGeometry args={[0.13, 24, 20]} />
              </mesh>
              <group position={[side * 0.02, 0.12, 0]} rotation={[0, 0, -side * 0.4]}>
                <mesh position={[0, 0.04, 0]} material={materials.deeperBlue}>
                  <cylinderGeometry args={[0.055, 0.065, 0.08, 16]} />
                </mesh>
                <mesh
                  position={[0, 0.21, 0]}
                  scale={[0.82, 1, 0.62]}
                  material={materials.whiteShell}
                >
                  <capsuleGeometry args={[0.052, 0.24, 10, 18]} />
                </mesh>
                <mesh
                  position={[-side * 0.018, 0.22, 0.015]}
                  scale={[0.7, 1, 0.55]}
                  material={materials.skyBlue}
                >
                  <capsuleGeometry args={[0.034, 0.12, 8, 12]} />
                </mesh>
              </group>
            </group>
          ))}
        </group>

        {/* Neck & Torso */}
        <mesh position={[0, 0.2, 0]} material={materials.joint}>
          <cylinderGeometry args={[0.19, 0.22, 0.14, 24]} />
        </mesh>

        <mesh position={[0, -0.28, 0]} geometry={geometries.body} material={materials.whiteShell} />
        <mesh
          position={[0, -0.22, 0.015]}
          geometry={geometries.chestVest}
          material={materials.skyBlue}
        />

        <mesh
          position={[0, 0.11, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          material={materials.whiteShell}
        >
          <torusGeometry args={[0.24, 0.032, 12, 28]} />
        </mesh>

        <mesh position={[0, -0.17, 0.405]} material={materials.deeperBlue}>
          <torusGeometry args={[0.125, 0.024, 16, 32]} />
        </mesh>
        <mesh
          ref={chestCoreRef}
          position={[0, -0.17, 0.4]}
          scale={[1, 1, 0.48]}
          material={materials.chestCore}
        >
          <sphereGeometry args={[0.105, 24, 24]} />
        </mesh>

        {/* Waving Arm (viewer-left) */}
        <group ref={waveArmRef} position={[-0.53, -0.06, 0.02]} rotation={[0, 0, -0.26]}>
          <mesh material={materials.skyBlue}>
            <sphereGeometry args={[0.125, 18, 18]} />
          </mesh>
          <mesh position={[0, -0.2, 0]} material={materials.whiteShell}>
            <capsuleGeometry args={[0.11, 0.28, 12, 20]} />
          </mesh>
          <mesh position={[0, -0.35, 0]} material={materials.whiteShell}>
            <sphereGeometry args={[0.115, 18, 18]} />
          </mesh>
        </group>

        {/* Idle Arm (viewer-right) */}
        <group ref={idleArmRef} position={[0.53, -0.06, 0.02]} rotation={[0, 0, 0.26]}>
          <mesh material={materials.skyBlue}>
            <sphereGeometry args={[0.125, 18, 18]} />
          </mesh>
          <mesh position={[0, -0.2, 0]} material={materials.whiteShell}>
            <capsuleGeometry args={[0.11, 0.28, 12, 20]} />
          </mesh>
          <mesh position={[0, -0.35, 0]} material={materials.whiteShell}>
            <sphereGeometry args={[0.115, 18, 18]} />
          </mesh>
        </group>
      </group>
    </>
  );
}

export function BuddyRobot3D({
  onWaveFinished,
  onError,
  compact = false,
  isSpeaking = false,
}: BuddyRobot3DProps) {
  const [webglOk, setWebglOk] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const onWaveFinishedRef = useRef(onWaveFinished);
  onWaveFinishedRef.current = onWaveFinished;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!hasWebGLSupport()) {
      setWebglOk(false);
      onWaveFinishedRef.current?.();
      onErrorRef.current?.();
    }
  }, []);

  if (!webglOk) {
    return null;
  }

  return (
    <div
      className={`pointer-events-none w-full select-none ${compact ? 'h-52 md:h-64' : 'h-64 md:h-80'}`}
      aria-label="Buddy 3D Robot"
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.22, 4.25], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        className="pointer-events-none"
        style={{ pointerEvents: 'none' }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.1;
          gl.domElement.style.pointerEvents = 'none';
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglOk(false);
            onWaveFinishedRef.current?.();
            onErrorRef.current?.();
          });
        }}
      >
        <BuddyMeshScene
          onWaveFinished={() => onWaveFinishedRef.current?.()}
          isSpeaking={isSpeaking}
          reducedMotion={reducedMotion}
        />
      </Canvas>
    </div>
  );
}
