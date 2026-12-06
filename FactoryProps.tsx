import {useFrame, useThree} from '@react-three/fiber';
import {CuboidCollider, RigidBody} from '@react-three/rapier';
import React, {forwardRef, useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {
  EXIT_SHUTTER_POS,
  FACTORY_BOUNDS,
  FACTORY_WALLS,
  MOTORBIKE_POS,
} from './factoryMap';
import type {
  BikePartId,
  ContainerDef,
  LockerDef,
  Position3D,
} from './types';

// ============================================================================
// Procedural Canvas Textures (Zero external image dependencies)
// ============================================================================

function makeCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function useFactoryTextures() {
  return useMemo(() => {
    const concreteFloor = makeCanvasTexture((ctx, s) => {
      ctx.fillStyle = '#363b42';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) {
        const x = (i * 73) % s;
        const y = (i * 137 + Math.floor(i / 7)) % s;
        const shade = i % 3 === 0 ? 42 : i % 3 === 1 ? 64 : 28;
        ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
        ctx.fillRect(x, y, 3, 3);
      }
      ctx.fillStyle = 'rgba(18, 20, 24, 0.38)';
      ctx.beginPath();
      ctx.arc(s * 0.3, s * 0.65, 28, 0, Math.PI * 2);
      ctx.arc(s * 0.78, s * 0.28, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c2026';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.beginPath();
      ctx.moveTo(s / 2, 0);
      ctx.lineTo(s / 2, s);
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
    }, 24, 20, 256);

    const corrugatedWall = makeCanvasTexture((ctx, s) => {
      ctx.fillStyle = '#323842';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 16) {
        ctx.fillStyle = '#252a32';
        ctx.fillRect(x, 0, 6, s);
        ctx.fillStyle = '#3f4752';
        ctx.fillRect(x + 6, 0, 4, s);
      }
      ctx.fillStyle = '#402e24';
      ctx.fillRect(0, s * 0.72, s, s * 0.28);
      for (let i = 0; i < 40; i++) {
        const x = (i * 41) % s;
        const h = 20 + ((i * 19) % 70);
        ctx.fillStyle = 'rgba(110, 52, 28, 0.38)';
        ctx.fillRect(x, s * 0.72 - h * 0.5, 5, h);
      }
      ctx.fillStyle = '#1b1f25';
      ctx.fillRect(0, s * 0.71, s, 4);
    }, 4, 1, 256);

    const hazardWall = makeCanvasTexture((ctx, s) => {
      ctx.fillStyle = '#323842';
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, s * 0.72, s, s * 0.16);
      ctx.clip();
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, s * 0.72, s, s * 0.16);
      ctx.fillStyle = '#18181b';
      for (let x = -s; x < s * 2; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, s * 0.72);
        ctx.lineTo(x + 16, s * 0.72);
        ctx.lineTo(x - 8, s * 0.88);
        ctx.lineTo(x - 24, s * 0.88);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }, 3, 1, 256);

    const asphaltRoad = makeCanvasTexture((ctx, s) => {
      ctx.fillStyle = '#1f242c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2000; i++) {
        const x = (i * 53) % s;
        const y = (i * 97) % s;
        ctx.fillStyle = i % 2 === 0 ? '#2a313b' : '#171b22';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(0, s * 0.48, s * 0.55, 8);
    }, 12, 2, 256);

    return {concreteFloor, corrugatedWall, hazardWall, asphaltRoad};
  }, []);
}

// ============================================================================
// Reusable 3D Part Mesh (used both in World containers & Held in Player Hand!)
// ============================================================================

export function BikePartMesh({partId}: {partId: BikePartId}) {
  if (partId === 'fuel_can') {
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.46, 0.22]} />
          <meshStandardMaterial color="#dc2626" roughness={0.42} metalness={0.3} />
        </mesh>
        <mesh position={[0.09, 0.28, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.13, 8]} />
          <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[-0.07, 0.27, 0]}>
          <boxGeometry args={[0.18, 0.055, 0.075]} />
          <meshStandardMaterial color="#991b1b" />
        </mesh>
        <mesh position={[0, 0.02, -0.115]}>
          <boxGeometry args={[0.24, 0.14, 0.015]} />
          <meshStandardMaterial color="#facc15" roughness={0.4} />
        </mesh>
      </group>
    );
  }
  if (partId === 'spark_plug') {
    return (
      <group rotation={[0.3, 0, 0.2]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.06, 0.06, 0.38, 12]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.22} />
        </mesh>
        <mesh position={[0, -0.15, 0]}>
          <cylinderGeometry args={[0.085, 0.085, 0.14, 6]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.032, 0.032, 0.09, 8]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={1.6}
            metalness={0.9}
          />
        </mesh>
      </group>
    );
  }
  if (partId === 'drive_chain') {
    return (
      <group rotation={[Math.PI / 3, 0, 0]}>
        <mesh castShadow>
          <torusGeometry args={[0.21, 0.055, 10, 22]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.28} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.11, 0.038, 8, 16]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.3} />
        </mesh>
      </group>
    );
  }
  if (partId === 'battery_pack') {
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.3, 0.28]} />
          <meshStandardMaterial color="#1e293b" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.16, 0]}>
          <boxGeometry args={[0.38, 0.045, 0.24]} />
          <meshStandardMaterial
            color="#10b981"
            emissive="#059669"
            emissiveIntensity={1.4}
          />
        </mesh>
        <mesh position={[-0.12, 0.21, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.07, 8]} />
          <meshStandardMaterial color="#ef4444" metalness={0.7} />
        </mesh>
        <mesh position={[0.12, 0.21, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.07, 8]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.7} />
        </mesh>
      </group>
    );
  }
  // ignition_key
  return (
    <group rotation={[0, 0, 0.35]}>
      <mesh position={[0, 0.12, 0]}>
        <torusGeometry args={[0.11, 0.032, 8, 16]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#eab308"
          emissiveIntensity={1.8}
          metalness={0.85}
          roughness={0.2}
        />
      </mesh>
      <mesh position={[0, -0.09, 0]}>
        <boxGeometry args={[0.055, 0.27, 0.028]} />
        <meshStandardMaterial color="#fde047" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0.045, -0.16, 0]}>
        <boxGeometry args={[0.065, 0.07, 0.028]} />
        <meshStandardMaterial color="#fde047" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

// ============================================================================
// First-Person Viewmodel Hands (Left: Industrial Flashlight | Right: Held Part!)
// ============================================================================

const _handPos = new THREE.Vector3();
const _handOffset = new THREE.Vector3();

export function FirstPersonHands({
  heldPart,
  flashlightOn,
  visible,
  bobPhaseRef,
  isMovingRef,
}: {
  heldPart: BikePartId | null;
  flashlightOn: boolean;
  visible: boolean;
  bobPhaseRef: React.MutableRefObject<number>;
  isMovingRef: React.MutableRefObject<boolean>;
}) {
  const rigRef = useRef<THREE.Group>(null);
  const {camera} = useThree();

  useFrame(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.visible = visible;
    if (!visible) return;

    const bob = isMovingRef.current ? bobPhaseRef.current : 0;
    const swayX = isMovingRef.current ? Math.cos(bob * 0.5) * 0.018 : 0;
    const swayY = isMovingRef.current ? Math.abs(Math.sin(bob * 0.5)) * 0.022 : 0;

    _handOffset.set(swayX, -swayY, 0).applyQuaternion(camera.quaternion);
    _handPos.copy(camera.position).add(_handOffset);
    rig.position.copy(_handPos);
    rig.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={rigRef} renderOrder={20}>
      {/* Left Hand + Handheld Industrial Metal Flashlight */}
      <group position={[-0.31, -0.27, -0.52]} rotation={[0.06, 0.14, 0]}>
        {/* Forearm sleeve */}
        <mesh position={[-0.03, -0.12, 0.18]} rotation={[0.45, 0, 0]}>
          <boxGeometry args={[0.1, 0.1, 0.34]} />
          <meshStandardMaterial color="#1f2937" roughness={0.85} />
        </mesh>
        {/* Hand gripping flashlight */}
        <mesh position={[0, -0.02, 0.02]}>
          <boxGeometry args={[0.095, 0.095, 0.12]} />
          <meshStandardMaterial color="#d4a373" roughness={0.75} />
        </mesh>
        {/* Flashlight steel body */}
        <mesh position={[0, 0.01, -0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.026, 0.24, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.35} />
        </mesh>
        {/* Flashlight lens bezel */}
        <mesh position={[0, 0.01, -0.17]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.044, 0.034, 0.05, 10]} />
          <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Glowing bulb lens */}
        <mesh position={[0, 0.01, -0.196]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.036, 0.036, 0.01, 10]} />
          <meshStandardMaterial
            color={flashlightOn ? '#fef9c3' : '#334155'}
            emissive={flashlightOn ? '#fde047' : '#000000'}
            emissiveIntensity={flashlightOn ? 3.2 : 0}
          />
        </mesh>
      </group>

      {/* Right Hand — Visibly Holding the Carried Motorbike Part! */}
      {heldPart && (
        <group position={[0.31, -0.25, -0.56]} rotation={[0.08, -0.28, 0.05]}>
          {/* Forearm sleeve */}
          <mesh position={[0.04, -0.14, 0.22]} rotation={[0.45, -0.1, 0]}>
            <boxGeometry args={[0.105, 0.105, 0.36]} />
            <meshStandardMaterial color="#1f2937" roughness={0.85} />
          </mesh>
          {/* Right hand fingers gripping under item */}
          <mesh position={[0, -0.08, 0.03]}>
            <boxGeometry args={[0.11, 0.085, 0.13]} />
            <meshStandardMaterial color="#d4a373" roughness={0.75} />
          </mesh>
          {/* Scaled 3D Model of the Exact Motorbike Part Being Carried! */}
          <group position={[0, 0.07, -0.02]} scale={[0.58, 0.58, 0.58]}>
            <BikePartMesh partId={heldPart} />
          </group>
        </group>
      )}
    </group>
  );
}

// ============================================================================
// Searchable Factory Furniture: Drawers, Cupboards & Worktables
// ============================================================================

export function SearchableContainer({
  container,
  isOpen,
  isNearby,
}: {
  container: ContainerDef;
  isOpen: boolean;
  isNearby: boolean;
  [key: string]: any;
}) {
  const drawerSlideRef = useRef<THREE.Group>(null);
  const leftDoorRef = useRef<THREE.Group>(null);
  const rightDoorRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const k = Math.min(1, delta * 9);
    if (drawerSlideRef.current) {
      const targetZ = isOpen ? -0.56 : 0;
      drawerSlideRef.current.position.z = THREE.MathUtils.lerp(
        drawerSlideRef.current.position.z,
        targetZ,
        k,
      );
    }
    if (leftDoorRef.current && rightDoorRef.current) {
      const targetAngle = isOpen ? -1.75 : 0;
      leftDoorRef.current.rotation.y = THREE.MathUtils.lerp(
        leftDoorRef.current.rotation.y,
        targetAngle,
        k,
      );
      rightDoorRef.current.rotation.y = THREE.MathUtils.lerp(
        rightDoorRef.current.rotation.y,
        -targetAngle,
        k,
      );
    }
  });

  const handleColor = isNearby ? '#fde047' : '#f59e0b';
  const handleGlow = isNearby ? 2.4 : 0.7;

  return (
    <group>
      {/* Physics collider for furniture body */}
      <RigidBody
        type="fixed"
        position={[
          container.position[0],
          container.colliderSize[1] / 2,
          container.position[2],
        ]}
        colliders={false}>
        <CuboidCollider
          args={[
            container.colliderSize[0] / 2,
            container.colliderSize[1] / 2,
            container.colliderSize[2] / 2,
          ]}
        />
      </RigidBody>

      <group position={container.position} rotation={[0, container.rotY, 0]}>
        {container.kind === 'drawer' && (
          <group>
            {/* Heavy industrial steel drawer cabinet / desk body */}
            <mesh position={[0, 0.48, 0.08]} castShadow receiveShadow>
              <boxGeometry args={[1.38, 0.96, 1.05]} />
              <meshStandardMaterial color="#3b2f2a" roughness={0.78} metalness={0.25} />
            </mesh>
            {/* Steel tabletop rim */}
            <mesh position={[0, 0.98, 0.04]} castShadow>
              <boxGeometry args={[1.48, 0.07, 1.18]} />
              <meshStandardMaterial color="#475569" roughness={0.65} metalness={0.45} />
            </mesh>
            {/* Lower decorative drawer face */}
            <mesh position={[0, 0.26, -0.45]}>
              <boxGeometry args={[1.18, 0.34, 0.05]} />
              <meshStandardMaterial color="#2c2420" roughness={0.7} />
            </mesh>
            {/* Animated Top Sliding Drawer (slides forward along -Z when opened!) */}
            <group ref={drawerSlideRef}>
              {/* Drawer front plate */}
              <mesh position={[0, 0.72, -0.46]} castShadow>
                <boxGeometry args={[1.22, 0.32, 0.06]} />
                <meshStandardMaterial color="#52413a" roughness={0.68} />
              </mesh>
              {/* Drawer tray bottom & sides so opened drawer holds the part realistically! */}
              <mesh position={[0, 0.6, -0.1]}>
                <boxGeometry args={[1.14, 0.05, 0.72]} />
                <meshStandardMaterial color="#29201c" roughness={0.85} />
              </mesh>
              <mesh position={[-0.55, 0.72, -0.1]}>
                <boxGeometry args={[0.05, 0.24, 0.72]} />
                <meshStandardMaterial color="#382c26" roughness={0.8} />
              </mesh>
              <mesh position={[0.55, 0.72, -0.1]}>
                <boxGeometry args={[0.05, 0.24, 0.72]} />
                <meshStandardMaterial color="#382c26" roughness={0.8} />
              </mesh>
              {/* Warm amber metallic drawer handle */}
              <mesh position={[0, 0.74, -0.52]}>
                <boxGeometry args={[0.32, 0.06, 0.06]} />
                <meshStandardMaterial
                  color={handleColor}
                  emissive="#d97706"
                  emissiveIntensity={handleGlow}
                />
              </mesh>
            </group>
          </group>
        )}

        {container.kind === 'cupboard' && (
          <group>
            {/* Back, Left, Right, Top, Bottom & Mid-Shelf of steel industrial cupboard */}
            <mesh position={[0, 1.1, 0.42]} castShadow receiveShadow>
              <boxGeometry args={[1.5, 2.2, 0.08]} />
              <meshStandardMaterial color="#273240" metalness={0.5} roughness={0.65} />
            </mesh>
            <mesh position={[-0.71, 1.1, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.08, 2.2, 0.92]} />
              <meshStandardMaterial color="#2e3b4b" metalness={0.5} roughness={0.65} />
            </mesh>
            <mesh position={[0.71, 1.1, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.08, 2.2, 0.92]} />
              <meshStandardMaterial color="#2e3b4b" metalness={0.5} roughness={0.65} />
            </mesh>
            <mesh position={[0, 2.16, 0]} castShadow>
              <boxGeometry args={[1.54, 0.08, 0.96]} />
              <meshStandardMaterial color="#374557" metalness={0.55} roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.06, 0]}>
              <boxGeometry args={[1.54, 0.12, 0.96]} />
              <meshStandardMaterial color="#1d2530" metalness={0.5} roughness={0.7} />
            </mesh>
            {/* Interior shelf where parts sit clearly when doors swing open */}
            <mesh position={[0, 0.88, 0.02]}>
              <boxGeometry args={[1.38, 0.06, 0.82]} />
              <meshStandardMaterial color="#3c4b5e" metalness={0.5} roughness={0.6} />
            </mesh>
            <mesh position={[0, 1.56, 0.02]}>
              <boxGeometry args={[1.38, 0.06, 0.82]} />
              <meshStandardMaterial color="#3c4b5e" metalness={0.5} roughness={0.6} />
            </mesh>

            {/* Left hinged cupboard door */}
            <group ref={leftDoorRef} position={[-0.68, 0, -0.44]}>
              <mesh position={[0.33, 1.1, 0]} castShadow>
                <boxGeometry args={[0.66, 2.02, 0.06]} />
                <meshStandardMaterial color="#3d4b5c" metalness={0.5} roughness={0.55} />
              </mesh>
              <mesh position={[0.58, 1.12, -0.05]}>
                <boxGeometry args={[0.05, 0.22, 0.05]} />
                <meshStandardMaterial
                  color={handleColor}
                  emissive="#d97706"
                  emissiveIntensity={handleGlow}
                />
              </mesh>
            </group>

            {/* Right hinged cupboard door */}
            <group ref={rightDoorRef} position={[0.68, 0, -0.44]}>
              <mesh position={[-0.33, 1.1, 0]} castShadow>
                <boxGeometry args={[0.66, 2.02, 0.06]} />
                <meshStandardMaterial color="#3d4b5c" metalness={0.5} roughness={0.55} />
              </mesh>
              <mesh position={[-0.58, 1.12, -0.05]}>
                <boxGeometry args={[0.05, 0.22, 0.05]} />
                <meshStandardMaterial
                  color={handleColor}
                  emissive="#d97706"
                  emissiveIntensity={handleGlow}
                />
              </mesh>
            </group>
          </group>
        )}

        {container.kind === 'table' && (
          <group>
            {/* Heavy wooden/steel workbench top */}
            <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.5, 0.1, 1.25]} />
              <meshStandardMaterial color="#594132" roughness={0.82} />
            </mesh>
            {/* 4 sturdy steel legs resting strictly at Y = 0 */}
            {[
              [-1.12, 0.41, -0.5],
              [1.12, 0.41, -0.5],
              [-1.12, 0.41, 0.5],
              [1.12, 0.41, 0.5],
            ].map((p, idx) => (
              <mesh key={idx} position={p as Position3D} castShadow>
                <boxGeometry args={[0.1, 0.82, 0.1]} />
                <meshStandardMaterial color="#272f3a" metalness={0.7} roughness={0.5} />
              </mesh>
            ))}
            {/* Decorative tabletop clutter (metal toolbox + blueprint paper) */}
            <mesh position={[-0.85, 1.0, 0.25]} castShadow>
              <boxGeometry args={[0.42, 0.18, 0.24]} />
              <meshStandardMaterial color="#7f1d1d" roughness={0.55} />
            </mesh>
            <mesh position={[0.78, 0.915, -0.18]}>
              <boxGeometry args={[0.52, 0.01, 0.36]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.95} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

// ============================================================================
// World Bike Part Pickup (visible once its drawer/cupboard is opened or dropped)
// ============================================================================

export function WorldBikePart({
  partId,
  position,
  color,
  visible,
}: {
  partId: BikePartId;
  position: Position3D;
  color: string;
  visible: boolean;
  [key: string]: any;
}) {
  const spinRef = useRef<THREE.Group>(null);

  useFrame(({clock}) => {
    if (!visible || !spinRef.current) return;
    const t = clock.getElapsedTime();
    spinRef.current.rotation.y = t * 1.1;
    spinRef.current.position.y = position[1] + Math.sin(t * 2.8) * 0.035;
  });

  if (!visible) return null;

  return (
    <group ref={spinRef} position={position}>
      <pointLight color={color} intensity={5.5} distance={4.5} decay={1.6} />
      <BikePartMesh partId={partId} />
    </group>
  );
}

// ============================================================================
// Terrifying Industrial Horror Antagonist — The Factory Stalker (facing -Z, Y=0)
// ============================================================================

export const FactoryStalker = forwardRef<
  THREE.Group,
  {
    animState: 'idle' | 'patrol' | 'chase' | 'attack';
  }
>(function FactoryStalker({animState}, ref) {
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const auraLightRef = useRef<THREE.PointLight>(null);

  useFrame(({clock}) => {
    const t = clock.getElapsedTime();
    const speed =
      animState === 'chase' ? 12.2 : animState === 'patrol' ? 6.5 : 2.0;
    const stride =
      animState === 'chase' ? 0.72 : animState === 'patrol' ? 0.38 : 0;

    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = Math.sin(t * speed) * stride;
      rightLegRef.current.rotation.x = -Math.sin(t * speed) * stride;
    }
    if (leftArmRef.current && rightArmRef.current) {
      if (animState === 'attack') {
        // Violent overhead-to-downward pipe wrench smash!
        rightArmRef.current.rotation.x = -1.75 + Math.sin(t * 16) * 1.35;
        leftArmRef.current.rotation.x = -0.65;
      } else if (animState === 'chase') {
        rightArmRef.current.rotation.x = -1.25 + Math.sin(t * speed) * 0.3;
        leftArmRef.current.rotation.x = -Math.sin(t * speed) * 0.58;
      } else {
        rightArmRef.current.rotation.x = -0.25 + Math.sin(t * speed) * 0.25;
        leftArmRef.current.rotation.x = -Math.sin(t * speed) * 0.25;
      }
    }
    if (headRef.current) {
      headRef.current.rotation.z =
        Math.sin(t * 2.5) * 0.09 +
        (animState === 'chase' || animState === 'attack'
          ? Math.sin(t * 18) * 0.08
          : 0);
    }
    if (auraLightRef.current) {
      auraLightRef.current.intensity =
        animState === 'attack'
          ? 36
          : animState === 'chase'
            ? 20 + Math.sin(t * 15) * 5
            : 11;
    }
  });

  return (
    <group ref={ref}>
      {/* Dramatic crimson horror light illuminating his mask & bloody apron clearly! */}
      <pointLight
        ref={auraLightRef}
        color="#ff3b3b"
        intensity={12}
        distance={11}
        decay={1.5}
        position={[0, 1.85, -0.65]}
        castShadow={false}
      />

      {/* Tall hunched torso: dark oil-soaked coveralls */}
      <mesh position={[0, 1.4, 0]} castShadow>
        <boxGeometry args={[0.66, 0.88, 0.4]} />
        <meshStandardMaterial color="#1d222a" roughness={0.86} />
      </mesh>
      {/* Heavy crimson-stained butcher/foundry apron */}
      <mesh position={[0, 1.24, -0.215]} castShadow>
        <boxGeometry args={[0.52, 0.94, 0.045]} />
        <meshStandardMaterial color="#3c1215" roughness={0.75} />
      </mesh>
      <mesh position={[0.11, 1.44, -0.242]}>
        <boxGeometry args={[0.24, 0.3, 0.02]} />
        <meshStandardMaterial color="#991b1b" roughness={0.42} />
      </mesh>
      <mesh position={[-0.13, 1.04, -0.242]}>
        <boxGeometry args={[0.2, 0.28, 0.02]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.38} />
      </mesh>

      {/* Broad hunched armored shoulders */}
      <mesh position={[-0.38, 1.7, 0]} castShadow>
        <boxGeometry args={[0.22, 0.24, 0.36]} />
        <meshStandardMaterial color="#2a313b" roughness={0.68} metalness={0.45} />
      </mesh>
      <mesh position={[0.38, 1.7, 0]} castShadow>
        <boxGeometry args={[0.22, 0.24, 0.36]} />
        <meshStandardMaterial color="#2a313b" roughness={0.68} metalness={0.45} />
      </mesh>

      {/* Terrifying Iron Welder's Horror Mask Head (facing -Z) */}
      <group ref={headRef} position={[0, 2.02, -0.08]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.45, 0.38]} />
          <meshStandardMaterial color="#4b525e" metalness={0.72} roughness={0.4} />
        </mesh>
        {/* Jagged iron mouth respirator grille */}
        <mesh position={[0, -0.09, -0.2]}>
          <boxGeometry args={[0.26, 0.14, 0.05]} />
          <meshStandardMaterial color="#14171c" metalness={0.85} roughness={0.3} />
        </mesh>
        {/* Crimson stain streaks across faceplate */}
        <mesh position={[0.09, 0.05, -0.196]}>
          <boxGeometry args={[0.13, 0.22, 0.02]} />
          <meshStandardMaterial color="#991b1b" roughness={0.45} />
        </mesh>
        <mesh position={[-0.1, -0.04, -0.196]}>
          <boxGeometry args={[0.09, 0.16, 0.02]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.5} />
        </mesh>
        {/* Piercing glowing crimson horror eyes */}
        <mesh position={[-0.09, 0.07, -0.205]}>
          <boxGeometry args={[0.09, 0.045, 0.03]} />
          <meshStandardMaterial
            color="#ff2e2e"
            emissive="#ff1111"
            emissiveIntensity={4.5}
          />
        </mesh>
        <mesh position={[0.09, 0.07, -0.205]}>
          <boxGeometry args={[0.09, 0.045, 0.03]} />
          <meshStandardMaterial
            color="#ff2e2e"
            emissive="#ff1111"
            emissiveIntensity={4.5}
          />
        </mesh>
      </group>

      {/* Left Arm */}
      <group ref={leftArmRef} position={[-0.45, 1.66, 0]}>
        <mesh position={[0, -0.37, 0]} castShadow>
          <boxGeometry args={[0.19, 0.74, 0.19]} />
          <meshStandardMaterial color="#242b34" roughness={0.85} />
        </mesh>
        <mesh position={[0, -0.76, -0.02]}>
          <boxGeometry args={[0.17, 0.15, 0.19]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.6} />
        </mesh>
      </group>

      {/* Right Arm + Massive Blood-Stained Heavy Steel Pipe Wrench */}
      <group ref={rightArmRef} position={[0.45, 1.66, 0]}>
        <mesh position={[0, -0.37, 0]} castShadow>
          <boxGeometry args={[0.19, 0.74, 0.19]} />
          <meshStandardMaterial color="#242b34" roughness={0.85} />
        </mesh>
        <mesh position={[0, -0.76, -0.02]}>
          <boxGeometry args={[0.17, 0.15, 0.19]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.6} />
        </mesh>
        {/* Massive Pipe Wrench pointing forward (-Z) */}
        <group position={[0, -0.76, -0.38]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.08, 1.0, 0.08]} />
            <meshStandardMaterial color="#7f1d1d" metalness={0.55} roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.49, -0.07]} castShadow>
            <boxGeometry args={[0.16, 0.25, 0.27]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0, -0.39, -0.17]}>
            <boxGeometry args={[0.15, 0.12, 0.16]} />
            <meshStandardMaterial color="#b91c1c" metalness={0.4} roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Heavy Legs & Work Boots (feet rest strictly at Y = 0) */}
      <group ref={leftLegRef} position={[-0.19, 0.94, 0]}>
        <mesh position={[0, -0.43, 0]} castShadow>
          <boxGeometry args={[0.23, 0.86, 0.25]} />
          <meshStandardMaterial color="#181c24" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.86, -0.06]} castShadow>
          <boxGeometry args={[0.25, 0.16, 0.38]} />
          <meshStandardMaterial color="#101216" roughness={0.8} />
        </mesh>
      </group>
      <group ref={rightLegRef} position={[0.19, 0.94, 0]}>
        <mesh position={[0, -0.43, 0]} castShadow>
          <boxGeometry args={[0.23, 0.86, 0.25]} />
          <meshStandardMaterial color="#181c24" roughness={0.9} />
        </mesh>
        <mesh position={[0, -0.86, -0.06]} castShadow>
          <boxGeometry args={[0.25, 0.16, 0.38]} />
          <meshStandardMaterial color="#101216" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
});

// ============================================================================
// Interactive Steel Hiding Locker (with solid collider when NOT inside!)
// ============================================================================

export function SteelLocker({
  locker,
  isPlayerInside,
  isNearby,
}: {
  locker: LockerDef;
  isPlayerInside: boolean;
  isNearby: boolean;
  [key: string]: any;
}) {
  const doorPivotRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!doorPivotRef.current) return;
    const targetAngle = isPlayerInside ? 0.04 : isNearby ? 0.45 : 0;
    doorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
      doorPivotRef.current.rotation.y,
      targetAngle,
      Math.min(1, delta * 9),
    );
  });

  return (
    <group>
      {!isPlayerInside && (
        <RigidBody
          type="fixed"
          position={[locker.position[0], 1.15, locker.position[2]]}
          colliders={false}>
          <CuboidCollider args={[0.52, 1.15, 0.52]} />
        </RigidBody>
      )}
      <group position={locker.position} rotation={[0, locker.rotY, 0]}>
        <mesh position={[0, 1.15, 0.46]} castShadow receiveShadow>
          <boxGeometry args={[1.05, 2.3, 0.08]} />
          <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.6} />
        </mesh>
        <mesh position={[-0.49, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 2.3, 1.0]} />
          <meshStandardMaterial color="#2b3647" metalness={0.55} roughness={0.6} />
        </mesh>
        <mesh position={[0.49, 1.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, 2.3, 1.0]} />
          <meshStandardMaterial color="#2b3647" metalness={0.55} roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.26, 0]} castShadow>
          <boxGeometry args={[1.06, 0.08, 1.02]} />
          <meshStandardMaterial color="#3c4a5e" metalness={0.6} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <boxGeometry args={[1.06, 0.08, 1.02]} />
          <meshStandardMaterial color="#1e2530" metalness={0.5} roughness={0.7} />
        </mesh>

        <group ref={doorPivotRef} position={[-0.46, 0, -0.46]}>
          <mesh position={[0.46, 0.72, 0]} castShadow>
            <boxGeometry args={[0.92, 1.4, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.52} />
          </mesh>
          <mesh position={[0.46, 2.08, 0]} castShadow>
            <boxGeometry args={[0.92, 0.36, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.52} />
          </mesh>
          {[1.48, 1.59, 1.71, 1.83].map((sy, idx) => (
            <mesh key={idx} position={[0.46, sy, 0]}>
              <boxGeometry args={[0.92, 0.045, 0.06]} />
              <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.5} />
            </mesh>
          ))}
          <mesh position={[0.05, 1.66, 0]}>
            <boxGeometry args={[0.1, 0.5, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.5} />
          </mesh>
          <mesh position={[0.87, 1.66, 0]}>
            <boxGeometry args={[0.1, 0.5, 0.06]} />
            <meshStandardMaterial color="#475569" metalness={0.55} roughness={0.5} />
          </mesh>
          <mesh position={[0.82, 1.16, -0.05]}>
            <boxGeometry args={[0.07, 0.22, 0.05]} />
            <meshStandardMaterial
              color={isNearby ? '#67e8f9' : '#22d3ee'}
              emissive="#06b6d4"
              emissiveIntensity={isNearby ? 2.4 : 0.85}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ============================================================================
// 3D Escape Motorbike in Garage Bay (authored facing -Z, wheels at Y = 0)
// ============================================================================

export const EscapeMotorbike = forwardRef<
  THREE.Group,
  {
    installedParts: BikePartId[];
    engineRunning: boolean;
  }
>(function EscapeMotorbike({installedParts, engineRunning}, ref) {
  const hasFuel = installedParts.includes('fuel_can');
  const hasSpark = installedParts.includes('spark_plug');
  const hasChain = installedParts.includes('drive_chain');
  const hasBattery = installedParts.includes('battery_pack');
  const hasKey = installedParts.includes('ignition_key');
  const ready = installedParts.length >= 5;

  const vibrateRef = useRef<THREE.Group>(null);
  useFrame(({clock}) => {
    if (!vibrateRef.current) return;
    if (engineRunning || ready) {
      vibrateRef.current.position.y = Math.sin(clock.getElapsedTime() * 48) * 0.008;
    } else {
      vibrateRef.current.position.y = 0;
    }
  });

  return (
    <group ref={ref} position={MOTORBIKE_POS} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.5, 4.0]} />
        <meshStandardMaterial color="#272d36" roughness={0.9} />
      </mesh>
      <group ref={vibrateRef}>
        {/* Front & Rear Wheels (radius 0.42 -> center y=0.42) */}
        <mesh position={[0, 0.42, -0.95]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.22, 18]} />
          <meshStandardMaterial color="#18181b" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.42, -0.95]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.24, 0.24, 0.24, 14]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.42, 0.92]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.28, 18]} />
          <meshStandardMaterial color="#18181b" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.42, 0.92]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.24, 0.24, 0.3, 14]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
        </mesh>

        {/* Steel Tubular Chassis */}
        <mesh position={[0, 0.68, 0]} castShadow>
          <boxGeometry args={[0.32, 0.36, 1.55]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.4} />
        </mesh>

        {/* Front Fork & Handlebars */}
        <mesh position={[-0.14, 0.88, -0.78]} rotation={[-0.3, 0, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.95, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0.14, 0.88, -0.78]} rotation={[-0.3, 0, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.95, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.28, -0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 0.88, 8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
        </mesh>

        {/* Leather Seat & Exhaust */}
        <mesh position={[0, 0.95, 0.38]} castShadow>
          <boxGeometry args={[0.36, 0.14, 0.78]} />
          <meshStandardMaterial color="#271c19" roughness={0.85} />
        </mesh>
        <mesh position={[0.22, 0.48, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 1.1, 10]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.25} />
        </mesh>

        {/* Assembled Visual Parts */}
        <mesh position={[0, 1.04, -0.25]} castShadow>
          <boxGeometry args={[0.44, 0.3, 0.65]} />
          <meshStandardMaterial
            color={hasFuel ? '#dc2626' : '#3f3f46'}
            metalness={0.5}
            roughness={hasFuel ? 0.3 : 0.85}
          />
        </mesh>
        <mesh position={[0, 0.66, -0.22]}>
          <boxGeometry args={[0.42, 0.34, 0.42]} />
          <meshStandardMaterial
            color={hasSpark ? '#38bdf8' : '#27272a'}
            emissive={hasSpark ? '#0284c7' : '#000000'}
            emissiveIntensity={hasSpark ? 0.9 : 0}
            metalness={0.8}
            roughness={0.3}
          />
        </mesh>
        {hasChain && (
          <mesh position={[-0.2, 0.44, 0.42]}>
            <boxGeometry args={[0.05, 0.16, 1.0]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.25} />
          </mesh>
        )}
        {hasBattery && (
          <mesh position={[0, 0.72, 0.42]}>
            <boxGeometry args={[0.38, 0.24, 0.28]} />
            <meshStandardMaterial
              color="#10b981"
              emissive="#059669"
              emissiveIntensity={0.85}
            />
          </mesh>
        )}
        <mesh position={[0, 1.12, -0.84]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14, 0.12, 0.14, 14]} />
          <meshStandardMaterial
            color={ready || hasKey ? '#fef08a' : '#475569'}
            emissive={ready ? '#fde047' : hasKey ? '#f59e0b' : '#000000'}
            emissiveIntensity={ready ? 4.2 : hasKey ? 1.6 : 0}
          />
        </mesh>
        {ready && (
          <pointLight
            color="#fef08a"
            intensity={30}
            distance={16}
            position={[0, 1.15, -1.35]}
          />
        )}
      </group>
    </group>
  );
});

// ============================================================================
// Stalled Intro Car on Exterior Highway (facing -X along road, wheels at Y = 0)
// ============================================================================

export function StalledIntroCar({
  position = [-5.5, 0, 52.5],
  headlightsOn = true,
}: {
  position?: [number, number, number];
  headlightsOn?: boolean;
}) {
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({clock}) => {
    if (!lightRef.current) return;
    if (!headlightsOn) {
      lightRef.current.intensity = 0;
      return;
    }
    const t = clock.getElapsedTime();
    const flicker = Math.sin(t * 21) > -0.45 ? 1 : 0.25;
    lightRef.current.intensity = 22 * flicker;
  });

  return (
    <group position={position} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.95, 0.68, 4.3]} />
        <meshStandardMaterial color="#3b4d61" metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.32, 0.2]} castShadow>
        <boxGeometry args={[1.7, 0.56, 2.1]} />
        <meshStandardMaterial color="#2a3747" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.32, -0.86]}>
        <boxGeometry args={[1.62, 0.46, 0.06]} />
        <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.15} />
      </mesh>
      {[
        [-0.95, 0.36, -1.32],
        [0.95, 0.36, -1.32],
        [-0.95, 0.36, 1.32],
        [0.95, 0.36, 1.32],
      ].map((p, idx) => (
        <mesh
          key={idx}
          position={p as Position3D}
          rotation={[0, 0, Math.PI / 2]}
          castShadow>
          <cylinderGeometry args={[0.36, 0.36, 0.26, 14]} />
          <meshStandardMaterial color="#111318" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[-0.65, 0.74, -2.16]}>
        <boxGeometry args={[0.36, 0.16, 0.06]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fde047"
          emissiveIntensity={headlightsOn ? 3.5 : 0.1}
        />
      </mesh>
      <mesh position={[0.65, 0.74, -2.16]}>
        <boxGeometry args={[0.36, 0.16, 0.06]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fde047"
          emissiveIntensity={headlightsOn ? 3.5 : 0.1}
        />
      </mesh>
      <mesh position={[-0.65, 0.76, 2.16]}>
        <boxGeometry args={[0.36, 0.14, 0.06]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[0.65, 0.76, 2.16]}>
        <boxGeometry args={[0.36, 0.14, 0.06]} />
        <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.6} />
      </mesh>
      <pointLight
        ref={lightRef}
        color="#fef08a"
        intensity={20}
        distance={16}
        decay={1.4}
        position={[0, 0.9, -3.4]}
      />
    </group>
  );
}

// ============================================================================
// Industrial Lamp Fixture (Flickering sodium/emergency ceiling lamps)
// ============================================================================

function IndustrialLamp({
  position,
  color,
  intensity,
  distance = 20,
  flicker = false,
}: {
  position: [number, number, number];
  color: string;
  intensity: number;
  distance?: number;
  flicker?: boolean;
}) {
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({clock}) => {
    if (!lightRef.current || !flicker) return;
    const t = clock.getElapsedTime() + position[0] * 0.7;
    const f = 0.85 + Math.sin(t * 13) * 0.1 + (Math.sin(t * 29) > 0.88 ? -0.38 : 0);
    lightRef.current.intensity = Math.max(intensity * 0.35, intensity * f);
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.9, 6]} />
        <meshStandardMaterial color="#272c35" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <coneGeometry args={[0.45, 0.25, 10]} />
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={3.0} />
      </mesh>
      <pointLight
        ref={lightRef}
        color={color}
        intensity={intensity}
        distance={distance}
        decay={1.45}
        position={[0, -0.3, 0]}
        castShadow={false}
      />
    </group>
  );
}

// ============================================================================
// Massive 12-Room Multi-Wing Industrial Factory + Exterior Intro Highway
// ============================================================================

export function FactoryEnvironment({shutterOpen}: {shutterOpen: boolean}) {
  const textures = useFactoryTextures();
  const shutterRef = useRef<THREE.Mesh>(null);
  const vatGlowRef = useRef<THREE.PointLight>(null);
  const boilerGlowRef = useRef<THREE.PointLight>(null);

  useFrame(({clock}, delta) => {
    const t = clock.getElapsedTime();
    if (shutterRef.current) {
      const targetY = shutterOpen ? 6.6 : 2.3;
      shutterRef.current.position.y = THREE.MathUtils.lerp(
        shutterRef.current.position.y,
        targetY,
        Math.min(1, delta * 3.5),
      );
    }
    if (vatGlowRef.current) {
      vatGlowRef.current.intensity = 24 + Math.sin(t * 2.6) * 5;
    }
    if (boilerGlowRef.current) {
      boilerGlowRef.current.intensity = 30 + Math.sin(t * 14) * 6;
    }
  });

  const beamZs = useMemo(() => [-34, -22, -10, 2, 14, 26, 36], []);

  return (
    <group>
      {/* Solid Factory Interior Concrete Floor + Rapier Physics Floor (1m thick, top at Y=0) */}
      <RigidBody type="fixed" friction={1} colliders={false}>
        <CuboidCollider args={[80, 0.5, 80]} position={[0, -0.5, 10]} />
        <mesh position={[0, -0.5, 0]} receiveShadow>
          <boxGeometry args={[98, 1.0, 82]} />
          <meshStandardMaterial
            map={textures.concreteFloor}
            roughness={0.88}
            metalness={0.08}
          />
        </mesh>
      </RigidBody>

      {/* Exterior Nighttime Highway Yard for Intro Cutscene & Escape Finale */}
      <mesh position={[0, -0.02, 53]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[150, 28]} />
        <meshStandardMaterial
          map={textures.asphaltRoad}
          roughness={0.32}
          metalness={0.15}
        />
      </mesh>
      <mesh position={[0, -0.06, 76]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 28]} />
        <meshStandardMaterial color="#151920" roughness={0.95} />
      </mesh>

      {/* Industrial Factory Ceiling Roof & Steel Trusses */}
      <mesh position={[0, FACTORY_BOUNDS.wallHeight + 0.25, 0]}>
        <boxGeometry args={[98, 0.4, 82]} />
        <meshStandardMaterial color="#141820" roughness={0.92} />
      </mesh>
      {beamZs.map((bz) => (
        <mesh
          key={`beam-${bz}`}
          position={[0, FACTORY_BOUNDS.wallHeight - 0.25, bz]}>
          <boxGeometry args={[95, 0.35, 0.45]} />
          <meshStandardMaterial color="#252c37" metalness={0.65} roughness={0.5} />
        </mesh>
      ))}

      {/* Overhead Industrial Pipes spanning the main corridors */}
      {[-22, 18].map((px) => (
        <mesh
          key={`pipe-ns-${px}`}
          position={[px, 4.75, 0]}
          rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 76, 10]} />
          <meshStandardMaterial color="#523c31" metalness={0.6} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 4.75, 18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.2, 92, 10]} />
        <meshStandardMaterial color="#3d4959" metalness={0.65} roughness={0.5} />
      </mesh>

      {/* All Structural Walls, Enclosed Rooms, Door Lintels & Machinery Cover */}
      {FACTORY_WALLS.map((w) => {
        const baseY = w.baseY ?? 0;
        const centerY = baseY + w.h / 2;
        return (
          <RigidBody
            key={w.id}
            type="fixed"
            position={[w.x, centerY, w.z]}
            colliders={false}>
            {baseY < 2.2 && (
              <CuboidCollider args={[w.w / 2, w.h / 2, w.d / 2]} />
            )}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[w.w, w.h, w.d]} />
              {w.style === 'hazard' ? (
                <meshStandardMaterial
                  map={textures.hazardWall}
                  roughness={0.78}
                  metalness={0.25}
                />
              ) : w.style === 'lintel' ? (
                <meshStandardMaterial
                  color="#262d38"
                  roughness={0.72}
                  metalness={0.45}
                />
              ) : w.style === 'prop' ? (
                <meshStandardMaterial
                  color={
                    w.id.includes('boiler')
                      ? '#4a2e22'
                      : w.id.includes('vat')
                        ? '#1f3b32'
                        : w.id.includes('gen')
                          ? '#524420'
                          : w.id.includes('rack')
                            ? '#374151'
                            : '#333b48'
                  }
                  roughness={0.68}
                  metalness={0.42}
                />
              ) : (
                <meshStandardMaterial
                  map={textures.corrugatedWall}
                  roughness={0.82}
                  metalness={0.22}
                />
              )}
            </mesh>
          </RigidBody>
        );
      })}

      {/* Garage Bay Corrugated Exit Shutter Door (raises upward on victory!) */}
      <RigidBody
        type="fixed"
        position={[EXIT_SHUTTER_POS[0], 2.3, EXIT_SHUTTER_POS[2]]}
        colliders={false}>
        {!shutterOpen && <CuboidCollider args={[4.1, 2.3, 0.35]} />}
      </RigidBody>
      <mesh
        ref={shutterRef}
        position={[EXIT_SHUTTER_POS[0], 2.3, EXIT_SHUTTER_POS[2]]}
        castShadow
        receiveShadow>
        <boxGeometry args={[8.2, 4.6, 0.45]} />
        <meshStandardMaterial
          map={textures.hazardWall}
          metalness={0.55}
          roughness={0.55}
        />
      </mesh>
      {/* Glowing emerald EXIT sign above Garage Bay Shutter */}
      <mesh position={[EXIT_SHUTTER_POS[0], 4.85, EXIT_SHUTTER_POS[2] - 0.55]}>
        <boxGeometry args={[2.0, 0.48, 0.14]} />
        <meshStandardMaterial
          color="#10b981"
          emissive="#10b981"
          emissiveIntensity={2.8}
        />
      </mesh>

      {/* --- Distinct Landmark Props inside Enclosed Rooms --- */}

      {/* Holding Cell: Rusty Steel Cot & Iron Doorway Bars */}
      <group position={[-45.2, 0, 29.5]}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[2.2, 0.14, 1.05]} />
          <meshStandardMaterial color="#475569" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.58, 0]}>
          <boxGeometry args={[2.05, 0.14, 0.92]} />
          <meshStandardMaterial color="#64748b" roughness={0.95} />
        </mesh>
      </group>
      {[-41.0, -40.5, -37.5, -37.0].map((bx, i) => (
        <mesh key={`cell-bar-${i}`} position={[bx, 2.2, 24]}>
          <cylinderGeometry args={[0.045, 0.045, 4.4, 8]} />
          <meshStandardMaterial color="#525864" metalness={0.75} roughness={0.45} />
        </mesh>
      ))}

      {/* Security Room: Bank of Glowing CRT Monitors */}
      {[-27, -25.5, -24].map((mx, idx) => (
        <group key={`sec-mon-${idx}`} position={[mx, 1.05, 38.6]}>
          <mesh>
            <boxGeometry args={[0.7, 0.52, 0.45]} />
            <meshStandardMaterial color="#272f3a" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.02, -0.24]}>
            <boxGeometry args={[0.54, 0.36, 0.04]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0284c7"
              emissiveIntensity={1.8}
            />
          </mesh>
        </group>
      ))}

      {/* Boiler Furnace Room: Roaring Glowing Furnace Grates */}
      <mesh position={[-36.85, 1.5, -24]}>
        <boxGeometry args={[0.14, 1.3, 2.0]} />
        <meshStandardMaterial
          color="#ff6b1a"
          emissive="#ea580c"
          emissiveIntensity={3.4}
        />
      </mesh>
      <mesh position={[-29, 1.5, -25.85]}>
        <boxGeometry args={[2.0, 1.3, 0.14]} />
        <meshStandardMaterial
          color="#ff6b1a"
          emissive="#ea580c"
          emissiveIntensity={3.4}
        />
      </mesh>
      <pointLight
        ref={boilerGlowRef}
        color="#ff7828"
        intensity={28}
        distance={22}
        decay={1.4}
        position={[-34, 2.6, -27]}
      />

      {/* Chemical Lab: Glowing Emerald Chemical Vats */}
      {[
        [-11, -27],
        [6, -27],
      ].map(([vx, vz], idx) => (
        <group key={`vat-detail-${idx}`} position={[vx, 0, vz]}>
          <mesh position={[0, 2.3, 0]}>
            <cylinderGeometry args={[1.55, 1.55, 3.1, 16]} />
            <meshStandardMaterial
              color="#10b981"
              emissive="#059669"
              emissiveIntensity={1.5}
              roughness={0.25}
              metalness={0.3}
            />
          </mesh>
          <mesh position={[0, 4.15, 0]}>
            <cylinderGeometry args={[1.65, 1.65, 0.4, 16]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.4} />
          </mesh>
        </group>
      ))}
      <pointLight
        ref={vatGlowRef}
        color="#10b981"
        intensity={24}
        distance={22}
        decay={1.4}
        position={[-2, 3.0, -29]}
      />

      {/* Foreman Office: Glowing green CRT monitor on desk corner */}
      <group position={[44.4, 1.0, 34.8]}>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.62, 0.48, 0.48]} />
          <meshStandardMaterial color="#334155" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.27, -0.25]}>
          <boxGeometry args={[0.42, 0.34, 0.04]} />
          <meshStandardMaterial
            color="#4ade80"
            emissive="#22c55e"
            emissiveIntensity={2.0}
          />
        </mesh>
      </group>

      {/* Overhead Industrial Lamps spanning all 12 rooms & corridors */}
      <IndustrialLamp position={[-40, 4.6, 32]} color="#fbbf24" intensity={24} flicker />
      <IndustrialLamp position={[-23, 4.6, 31]} color="#93c5fd" intensity={24} />
      <IndustrialLamp position={[0, 4.6, 31]} color="#d1fae5" intensity={40} distance={24} />
      <IndustrialLamp position={[22, 4.6, 31]} color="#f5d0fe" intensity={22} />
      <IndustrialLamp position={[39, 4.6, 31]} color="#fef08a" intensity={26} flicker />
      <IndustrialLamp position={[-36, 4.6, 2]} color="#f59e0b" intensity={30} flicker />
      <IndustrialLamp position={[-2, 4.6, 1]} color="#fbbf24" intensity={32} />
      <IndustrialLamp position={[34, 4.6, 6]} color="#93c5fd" intensity={26} flicker />
      <IndustrialLamp position={[34, 4.6, -24]} color="#cbd5e1" intensity={30} flicker />
      <IndustrialLamp position={[-22, 4.6, 18]} color="#f97316" intensity={20} flicker />
      <IndustrialLamp position={[18, 4.6, 18]} color="#f97316" intensity={20} flicker />

      {/* Exterior Factory Gate Lamp & Stalled Car */}
      <IndustrialLamp position={[0, 4.8, 45]} color="#fbbf24" intensity={34} distance={24} flicker />
      <StalledIntroCar position={[-5.5, 0, 52.5]} headlightsOn />

      {/* Exterior Factory Facade Sign */}
      <mesh position={[0, 5.4, 41.15]}>
        <boxGeometry args={[10.5, 1.2, 0.2]} />
        <meshStandardMaterial color="#1e242d" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0, 5.4, 41.27]}>
        <boxGeometry args={[9.8, 0.22, 0.05]} />
        <meshStandardMaterial color="#dc2626" emissive="#dc2626" emissiveIntensity={2.4} />
      </mesh>
    </group>
  );
}

// ============================================================================
// Drifting Factory Dust Motes (Instanced, zero GC)
// ============================================================================

const DUST_COUNT = 200;
const _dustDummy = new THREE.Object3D();

export function AtmosphereDust() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => {
    const arr: {x: number; y: number; z: number; speed: number; phase: number}[] = [];
    for (let i = 0; i < DUST_COUNT; i++) {
      arr.push({
        x: ((i * 47.3) % 92) - 46,
        y: 0.4 + ((i * 19.7) % 4.4),
        z: ((i * 61.1) % 94) - 38,
        speed: 0.25 + (i % 5) * 0.08,
        phase: i * 0.61,
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < DUST_COUNT; i++) {
      _dustDummy.position.set(seeds[i].x, seeds[i].y, seeds[i].z);
      _dustDummy.scale.setScalar(0.036);
      _dustDummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dustDummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [seeds]);

  useFrame(({clock}) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    for (let i = 0; i < DUST_COUNT; i++) {
      const s = seeds[i];
      _dustDummy.position.set(
        s.x + Math.sin(t * s.speed + s.phase) * 0.45,
        s.y + Math.cos(t * s.speed * 0.8 + s.phase) * 0.25,
        s.z + Math.sin(t * s.speed * 0.6 + s.phase) * 0.45,
      );
      _dustDummy.scale.setScalar(0.036);
      _dustDummy.updateMatrix();
      mesh.setMatrixAt(i, _dustDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, DUST_COUNT]}
      frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#cbd5e1" transparent opacity={0.4} />
    </instancedMesh>
  );
}
