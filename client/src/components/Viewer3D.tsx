import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Float,
  Html,
  Lightformer,
  OrbitControls,
  RoundedBox,
  useGLTF,
} from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { useSettings } from '../context/SettingsContext';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  Grid,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';

export type ViewerModelType = 'airpods' | 'sneaker' | 'smartwatch' | 'shield';
export type CustomModelFormat = 'glb' | 'gltf' | 'obj' | 'stl';

export interface ExtractedModelStats {
  format: CustomModelFormat;
  vertices: number;
  triangles: number;
  meshes: number;
  materialCount: number;
  meshNames: string[];
  textures: number;
  hasTextures: boolean;
  hasNormals: boolean;
  hasUVs: boolean;
  boundingBox: {
    width: number;
    height: number;
    depth: number;
  };
  dimensionsLabel: string;
}

export interface ModelSnapshotPayload {
  snapshotDataUrl: string;
  meshStats: ExtractedModelStats;
}

export interface ViewerHotspot {
  id: string;
  label: string;
  position: [number, number, number];
  checkTip: string;
  explodedOffset?: [number, number, number];
}

export interface Viewer3DProps {
  /** Built-in procedural CAD model type (also used as fallback if model3dUrl fails). */
  modelType?: ViewerModelType | string;
  /** Optional external .glb / .gltf / .obj / .stl URL or Object URL. */
  model3dUrl?: string | null;
  /** Explicit format when loading a blob:/ObjectURL without a file extension. */
  customFileFormat?: CustomModelFormat | null;
  /** Callback fired automatically once a custom 3D model loads with extracted geometry stats. */
  onModelStats?: (stats: ExtractedModelStats) => void;
  /** Callback fired ~250ms after render with a real PNG WebGL snapshot + meshStats. */
  onSnapshot?: (payload: ModelSnapshotPayload) => void;
  /** Callback fired if a custom 3D model fails to parse/load. */
  onModelError?: (message: string) => void;
  /** Optional authenticity hotspot pins (matches ProductCatalog.hotspotsJson). */
  hotspots?: ViewerHotspot[];
  /** Optional controlled selected hotspot id. */
  selectedHotspotId?: string | null;
  /** Callback invoked when user selects or clears a hotspot. */
  onHotspotSelect?: (hotspot: ViewerHotspot | null) => void;
  /** CSS height for the viewer container. Defaults to "520px". */
  height?: string;
  /** Additional container classes. */
  className?: string;
  /** Initial auto-rotate state. */
  autoRotate?: boolean;
  /** Initial CAD wireframe state. */
  initialWireframe?: boolean;
  /** Initial exploded/inspection view state. */
  initialExploded?: boolean;
  /** Show bottom toolbar controls. Defaults to true. */
  showControls?: boolean;
  /** Show hotspot pins by default. Defaults to true for product models, false for shield unless hotspots provided. */
  showHotspots?: boolean;
  /** Subtle model title shown in the top-left HUD pill. */
  title?: string;
  /** Show compact HUD chrome (ideal for hero embeds). */
  compact?: boolean;
}

const MODEL_LABELS: Record<ViewerModelType, string> = {
  airpods: 'AirPods Pro (2nd Gen) — CAD Twin',
  sneaker: 'Air Force 1 Low — CAD Twin',
  smartwatch: 'Watch Ultra 2 (49mm) — CAD Twin',
  shield: 'TRUSTMARK Verification Shield',
};

const DEFAULT_CAMERA: Record<ViewerModelType, [number, number, number]> = {
  airpods: [2.6, 1.5, 3.6],
  sneaker: [3.2, 1.4, 3.8],
  smartwatch: [2.8, 1.6, 3.8],
  shield: [0, 0.25, 4.6],
};

export const DEFAULT_HOTSPOTS: Record<ViewerModelType, ViewerHotspot[]> = {
  airpods: [
    {
      id: 'ap-hinge',
      label: 'Hinge Alignment',
      position: [0, 0.34, -0.56],
      explodedOffset: [0, 0.35, -0.45],
      checkTip:
        'Check CNC-machined anodized aluminum hinge flush with the seam — genuine units show zero wobble or plastic flash.',
    },
    {
      id: 'ap-led',
      label: 'Front LED Diffuser',
      position: [0, 0.08, 0.56],
      explodedOffset: [0, 0.02, 0.32],
      checkTip:
        'Authentic status LED sits invisibly beneath the ceramic shell with soft, even diffusion and no sharp pinhole glare.',
    },
    {
      id: 'ap-engraving',
      label: 'Serial Engraving',
      position: [0, 0.72, -0.06],
      explodedOffset: [0, 0.85, -0.05],
      checkTip:
        'Verify micro-etched serial number inside the lid matches both the outer retail box and Bluetooth device info.',
    },
    {
      id: 'ap-port',
      label: 'Port Cut-out & Speaker Grille',
      position: [0, -0.78, 0.06],
      explodedOffset: [0, -0.42, 0.12],
      checkTip:
        'Inspect symmetrical chamfered USB-C collar and evenly drilled acoustic speaker cutouts along the bottom edge.',
    },
  ],
  sneaker: [
    {
      id: 'nk-swoosh',
      label: 'Logo Spacing & Swoosh',
      position: [0.06, 0.12, 0.49],
      explodedOffset: [0, 0.22, 0.45],
      checkTip:
        'Count uniform single-needle stitch density along the Swoosh curve with razor-tapered ends and zero loose threads.',
    },
    {
      id: 'nk-stitching',
      label: 'Sole Stitching Line',
      position: [-0.25, -0.31, 0.52],
      explodedOffset: [-0.08, -0.48, 0.18],
      checkTip:
        'Genuine cupsoles display an even recessed stitch trench wrapping continuously with tight thread tension and clean midsole paint.',
    },
    {
      id: 'nk-toebox',
      label: 'Toe-Box Perforations',
      position: [0.95, -0.06, 0.02],
      explodedOffset: [0.35, 0.08, 0],
      checkTip:
        'Radial toe perforations should be cleanly punched through tumbled leather in symmetrical curving arcs.',
    },
    {
      id: 'nk-heel',
      label: 'Heel Tab Alignment',
      position: [-1.18, 0.36, 0],
      explodedOffset: [-0.46, 0.36, 0],
      checkTip:
        'Inspect crisp embroidery alignment and symmetrical curve on the heel tab with balanced vertical letter spacing.',
    },
  ],
  smartwatch: [
    {
      id: 'aw-crown',
      label: 'Digital Crown & Orange Ring',
      position: [0.88, 0.22, 0.0],
      explodedOffset: [0.55, 0.18, 0],
      checkTip:
        'Confirm deeply knurled titanium crown inside precision guard rails with a razor-sharp International Orange groove.',
    },
    {
      id: 'aw-action',
      label: 'Action Button & Siren Vents',
      position: [-0.82, 0.1, 0.06],
      explodedOffset: [-0.52, 0.1, 0],
      checkTip:
        'Check matte anodized orange Action button sits flush inside the chassis edge next to cleanly drilled dual siren ports.',
    },
    {
      id: 'aw-bezel',
      label: 'Sapphire Bezel Seam',
      position: [0, 0.68, 0.36],
      explodedOffset: [0, 0.42, 0.36],
      checkTip:
        'Raised titanium lip must surround flat sapphire crystal uniformly with zero adhesive residue or screen lift.',
    },
    {
      id: 'aw-sensor',
      label: 'Optical Sensor & Serial Back',
      position: [0, -0.1, -0.52],
      explodedOffset: [0, -0.14, -0.62],
      checkTip:
        'Verify glossy dark ceramic dome, concentric green photodiode rings, flush corner pentalobe screws, and micro-etched engraving.',
    },
  ],
  shield: [
    {
      id: 'sh-core',
      label: 'Cryptographic Shield Core',
      position: [0, 0.15, 0.35],
      explodedOffset: [0, 0.1, 0.45],
      checkTip:
        'Backed by SHA-256 product hashes and tamper-evident digital passport verification.',
    },
    {
      id: 'sh-ring',
      label: 'AI Telemetry Scan Ring',
      position: [1.32, 0.68, 0.0],
      explodedOffset: [0.35, 0.15, 0],
      checkTip:
        'Real-time ELA forensics, metadata scanning, and geometry matching run across every upload.',
    },
  ],
};

function normalizeModelType(value?: string | null): ViewerModelType {
  const key = (value ?? 'airpods').trim().toLowerCase();
  if (key.includes('sneak') || key.includes('shoe') || key.includes('af1') || key.includes('nike')) {
    return 'sneaker';
  }
  if (key.includes('watch') || key.includes('ultra')) {
    return 'smartwatch';
  }
  if (key.includes('shield') || key.includes('hero') || key.includes('trustmark')) {
    return 'shield';
  }
  return 'airpods';
}

function getBlueprintColor(bright = false): string {
  return bright ? '#BEF264' : '#A3E635';
}

function lerpGroup(
  ref: React.RefObject<THREE.Group | null>,
  targetX: number,
  targetY: number,
  targetZ: number,
  alpha: number,
) {
  if (!ref.current) return;
  ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, targetX, alpha);
  ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, targetY, alpha);
  ref.current.position.z = THREE.MathUtils.lerp(ref.current.position.z, targetZ, alpha);
}

/** Shared hook creating a memoized geometry and properly disposing it on unmount. */
function useDisposedGeometry<T extends THREE.BufferGeometry>(factory: () => T, deps: unknown[]): T {
  const geometry = useMemo(factory, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* Error Boundary for External GLB Loading                                    */
/* -------------------------------------------------------------------------- */

interface ModelErrorBoundaryProps {
  resetKey: string;
  fallback: ReactNode;
  onError?: () => void;
  children: ReactNode;
}

interface ModelErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ModelErrorBoundaryProps, ModelErrorBoundaryState> {
  state: ModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  componentDidUpdate(prevProps: ModelErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/* Procedural Material Helper Props                                           */
/* -------------------------------------------------------------------------- */

interface ProceduralProps {
  wireframe: boolean;
  exploded: boolean;
}

/* -------------------------------------------------------------------------- */
/* 1. Procedural AirPods Pro Charging Case                                    */
/* -------------------------------------------------------------------------- */

function AirPodsModel({ wireframe, exploded }: ProceduralProps) {
  const rootRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const hingeRef = useRef<THREE.Group>(null);
  const budsRef = useRef<THREE.Group>(null);
  const portGroupRef = useRef<THREE.Group>(null);
  const ledRef = useRef<THREE.Mesh>(null);

  const shellColor = wireframe ? getBlueprintColor() : '#e9eef2';
  const shellEmissive = wireframe ? '#A3E635' : '#000000';
  const metalColor = wireframe ? '#BEF264' : '#c7d0d9';

  useFrame((state, delta) => {
    const t = Math.min(1, delta * 5.5);
    const elapsed = state.clock.getElapsedTime();

    if (lidRef.current) {
      const targetRotX = exploded ? -0.92 : 0;
      lidRef.current.rotation.x = THREE.MathUtils.lerp(lidRef.current.rotation.x, targetRotX, t);
      lidRef.current.position.y = THREE.MathUtils.lerp(
        lidRef.current.position.y,
        exploded ? 0.56 : 0.31,
        t,
      );
    }

    lerpGroup(hingeRef, 0, exploded ? 0.34 : 0.3, exploded ? -0.96 : -0.51, t);
    lerpGroup(budsRef, 0, exploded ? 0.62 : 0.08, 0, t);
    lerpGroup(portGroupRef, 0, exploded ? -0.34 : 0, 0, t);

    if (ledRef.current) {
      const mat = ledRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.35 + Math.sin(elapsed * 2.6) * 0.45;
    }
  });

  const speakerOffsets = [-0.52, -0.4, -0.28, 0.28, 0.4, 0.52];

  return (
    <group ref={rootRef} position={[0, 0.05, 0]}>
      {/* Main lower charging case body */}
      <RoundedBox args={[2.08, 1.06, 0.96]} radius={0.34} smoothness={6} position={[0, -0.22, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={shellColor}
          roughness={wireframe ? 0.4 : 0.18}
          metalness={wireframe ? 0.2 : 0.08}
          wireframe={wireframe}
          emissive={shellEmissive}
          emissiveIntensity={wireframe ? 0.45 : 0}
        />
      </RoundedBox>

      {/* Subtle inner cavity plate visible when lid opens */}
      <RoundedBox args={[1.72, 0.08, 0.68]} radius={0.04} smoothness={3} position={[0, 0.29, 0]}>
        <meshStandardMaterial
          color={wireframe ? '#A3E635' : '#cbd5e1'}
          roughness={0.35}
          metalness={0.15}
          wireframe={wireframe}
        />
      </RoundedBox>

      {/* Crisp lid seam ring */}
      <RoundedBox args={[2.1, 0.025, 0.98]} radius={0.012} smoothness={2} position={[0, 0.315, 0]}>
        <meshStandardMaterial
          color={wireframe ? '#A3E635' : '#475569'}
          emissive={wireframe ? '#A3E635' : '#000000'}
          emissiveIntensity={wireframe ? 0.85 : 0}
          metalness={0.45}
          roughness={0.35}
        />
      </RoundedBox>

      {/* Wireframe CAD precision outer overlay */}
      {wireframe && (
        <RoundedBox args={[2.16, 1.66, 1.04]} radius={0.37} smoothness={4} position={[0, 0.05, 0]}>
          <meshBasicMaterial color="#A3E635" wireframe transparent opacity={0.18} />
        </RoundedBox>
      )}

      {/* Articulated Upper Lid pivoting around rear edge */}
      <group ref={lidRef} position={[0, 0.31, -0.46]}>
        <RoundedBox
          args={[2.08, 0.62, 0.96]}
          radius={0.31}
          smoothness={6}
          position={[0, 0.28, 0.46]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={shellColor}
            roughness={wireframe ? 0.4 : 0.16}
            metalness={wireframe ? 0.2 : 0.08}
            wireframe={wireframe}
            emissive={shellEmissive}
            emissiveIntensity={wireframe ? 0.5 : 0}
          />
        </RoundedBox>

        {/* Interior lid micro-engraved serial plate */}
        <mesh position={[0, 0.04, 0.46]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.15, 0.24]} />
          <meshStandardMaterial
            color={wireframe ? '#A3E635' : '#64748b'}
            emissive={wireframe ? '#BEF264' : '#84CC16'}
            emissiveIntensity={wireframe ? 0.6 : 0.18}
            roughness={0.5}
            metalness={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Rear Metallic Hinge Assembly */}
      <group ref={hingeRef} position={[0, 0.3, -0.51]}>
        <RoundedBox args={[1.16, 0.19, 0.11]} radius={0.05} smoothness={4} castShadow>
          <meshStandardMaterial
            color={metalColor}
            metalness={0.9}
            roughness={0.18}
            wireframe={wireframe}
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.5 : 0}
          />
        </RoundedBox>
        {[-0.48, 0.48].map((x) => (
          <mesh key={x} position={[x, 0, -0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 0.12, 16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.15} wireframe={wireframe} />
          </mesh>
        ))}
      </group>

      {/* Internal Earbud Silhouettes (emerge smoothly in Exploded View) */}
      <group ref={budsRef} position={[0, 0.08, 0]} visible={exploded || wireframe}>
        {[-0.48, 0.48].map((side) => (
          <group key={side} position={[side, 0, 0]}>
            {/* Stem */}
            <mesh position={[0, -0.22, 0]} castShadow>
              <cylinderGeometry args={[0.085, 0.072, 0.62, 20]} />
              <meshStandardMaterial
                color={shellColor}
                roughness={0.22}
                metalness={0.08}
                wireframe={wireframe}
                emissive={wireframe ? '#A3E635' : '#000000'}
                emissiveIntensity={wireframe ? 0.55 : 0}
              />
            </mesh>
            {/* Acoustic Head */}
            <mesh position={[side > 0 ? -0.11 : 0.11, 0.12, 0.06]} castShadow>
              <sphereGeometry args={[0.2, 24, 24]} />
              <meshStandardMaterial
                color={shellColor}
                roughness={0.2}
                metalness={0.06}
                wireframe={wireframe}
              />
            </mesh>
            {/* Silicone Ear Tip */}
            <mesh
              position={[side > 0 ? -0.26 : 0.26, 0.12, 0.11]}
              rotation={[0, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2]}
            >
              <coneGeometry args={[0.12, 0.16, 18]} />
              <meshStandardMaterial color={wireframe ? '#BEF264' : '#d8e0e6'} roughness={0.4} wireframe={wireframe} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Front Status LED Indicator */}
      <mesh ref={ledRef} position={[0, 0.08, 0.485]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.048, 24]} />
        <meshStandardMaterial
          color="#34D399"
          emissive="#10B981"
          emissiveIntensity={1.6}
          roughness={0.15}
        />
      </mesh>
      <mesh position={[0, 0.08, 0.481]}>
        <ringGeometry args={[0.052, 0.072, 24]} />
        <meshBasicMaterial color="#A3E635" transparent opacity={wireframe ? 0.85 : 0.28} />
      </mesh>

      {/* Rear Flush Setup Button */}
      <mesh position={[0, -0.25, -0.482]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.015, 28]} />
        <meshStandardMaterial
          color={wireframe ? '#A3E635' : '#d5dde3'}
          metalness={0.35}
          roughness={0.3}
          wireframe={wireframe}
        />
      </mesh>

      {/* Right Side Recessed Lanyard Loop */}
      <group position={[1.04, -0.14, 0]}>
        <RoundedBox args={[0.04, 0.34, 0.16]} radius={0.02} smoothness={2}>
          <meshStandardMaterial color={metalColor} metalness={0.9} roughness={0.22} wireframe={wireframe} />
        </RoundedBox>
        {[-0.08, 0.08].map((y) => (
          <mesh key={y} position={[0.022, y, 0]} rotation={[0, Math.PI / 2, 0]}>
            <circleGeometry args={[0.036, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
        ))}
      </group>

      {/* Bottom USB-C Port & Speaker Grille Cutouts */}
      <group ref={portGroupRef}>
        {/* USB-C Metallic Collar */}
        <RoundedBox args={[0.38, 0.05, 0.15]} radius={0.04} smoothness={4} position={[0, -0.75, 0]}>
          <meshStandardMaterial
            color={metalColor}
            metalness={0.95}
            roughness={0.18}
            wireframe={wireframe}
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.5 : 0}
          />
        </RoundedBox>
        {/* USB-C Inner Dark Cavity */}
        <RoundedBox args={[0.3, 0.035, 0.095]} radius={0.025} smoothness={3} position={[0, -0.764, 0]}>
          <meshStandardMaterial color="#050b0e" roughness={0.9} />
        </RoundedBox>
        {/* USB-C Center Pin Tongue */}
        <mesh position={[0, -0.768, 0]}>
          <boxGeometry args={[0.2, 0.015, 0.025]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.8} roughness={0.3} />
        </mesh>

        {/* Bottom Speaker Grille Holes */}
        {speakerOffsets.map((x) => (
          <mesh key={x} position={[x, -0.755, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.024, 14]} />
            <meshStandardMaterial
              color={wireframe ? '#BEF264' : '#090d12'}
              emissive={wireframe ? '#A3E635' : '#000000'}
              emissiveIntensity={wireframe ? 0.8 : 0}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Procedural Low-Top Sneaker Silhouette (Air Force 1 inspired)            */
/* -------------------------------------------------------------------------- */

function SneakerModel({ wireframe, exploded }: ProceduralProps) {
  const soleRef = useRef<THREE.Group>(null);
  const upperRef = useRef<THREE.Group>(null);
  const swooshLRef = useRef<THREE.Mesh>(null);
  const swooshRRef = useRef<THREE.Mesh>(null);
  const heelTabRef = useRef<THREE.Group>(null);
  const tongueRef = useRef<THREE.Group>(null);

  const upperGeo = useDisposedGeometry(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.26, -0.18);
    shape.lineTo(1.24, -0.18);
    shape.quadraticCurveTo(1.38, -0.1, 1.33, 0.08);
    shape.quadraticCurveTo(1.24, 0.24, 0.82, 0.26);
    shape.quadraticCurveTo(0.45, 0.29, 0.08, 0.62);
    shape.lineTo(-0.2, 0.56);
    shape.quadraticCurveTo(-0.48, 0.36, -0.82, 0.48);
    shape.quadraticCurveTo(-1.05, 0.62, -1.24, 0.48);
    shape.quadraticCurveTo(-1.35, 0.16, -1.26, -0.18);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.07,
      bevelSegments: 5,
    });
    geo.translate(0, 0, -0.36);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const swooshGeo = useDisposedGeometry(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.78, 0.22);
    shape.quadraticCurveTo(-0.56, -0.02, -0.18, -0.04);
    shape.quadraticCurveTo(0.28, -0.04, 0.74, 0.25);
    shape.quadraticCurveTo(0.22, -0.18, -0.26, -0.22);
    shape.quadraticCurveTo(-0.7, -0.22, -0.88, 0.04);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }, []);

  useFrame((_state, delta) => {
    const t = Math.min(1, delta * 5.2);
    lerpGroup(soleRef, 0, exploded ? -0.44 : 0, 0, t);
    lerpGroup(upperRef, 0, exploded ? 0.14 : 0, 0, t);
    lerpGroup(heelTabRef, exploded ? -0.42 : 0, exploded ? 0.34 : 0, 0, t);
    lerpGroup(tongueRef, exploded ? 0.1 : 0, exploded ? 0.56 : 0, 0, t);

    if (swooshLRef.current) {
      swooshLRef.current.position.z = THREE.MathUtils.lerp(
        swooshLRef.current.position.z,
        exploded ? 0.8 : 0.455,
        t,
      );
    }
    if (swooshRRef.current) {
      swooshRRef.current.position.z = THREE.MathUtils.lerp(
        swooshRRef.current.position.z,
        exploded ? -0.8 : -0.455,
        t,
      );
    }
  });

  const leatherColor = wireframe ? getBlueprintColor() : '#edf1f5';
  const accentColor = wireframe ? '#BEF264' : '#84CC16';

  // Sole stitching dash coordinates along both sides + front curve
  const sideStitchXs = useMemo(() => {
    const list: number[] = [];
    for (let x = -1.16; x <= 1.12; x += 0.19) {
      list.push(Number(x.toFixed(2)));
    }
    return list;
  }, []);

  // Radial toe-box perforation grid
  const perforations = useMemo(() => {
    const pts: Array<[number, number]> = [];
    const rings = [
      { cx: 0.96, r: 0.08, count: 3 },
      { cx: 0.84, r: 0.18, count: 5 },
      { cx: 0.72, r: 0.28, count: 7 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const angle = -0.95 + (1.9 * i) / Math.max(1, ring.count - 1);
        pts.push([ring.cx + Math.cos(angle) * 0.12, Math.sin(angle) * ring.r]);
      }
    }
    return pts;
  }, []);

  return (
    <group position={[0, -0.05, 0]} scale={[1.05, 1.05, 1.05]}>
      {/* Cupsole + Outsole + Stitching Trench */}
      <group ref={soleRef}>
        <RoundedBox args={[2.86, 0.34, 0.98]} radius={0.14} smoothness={5} position={[0.04, -0.36, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            color={wireframe ? getBlueprintColor() : '#e2e8f0'}
            roughness={wireframe ? 0.4 : 0.65}
            wireframe={wireframe}
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.4 : 0}
          />
        </RoundedBox>
        {/* Dark outsole rubber lip */}
        <RoundedBox args={[2.88, 0.09, 1.0]} radius={0.04} smoothness={3} position={[0.04, -0.52, 0]} receiveShadow>
          <meshStandardMaterial
            color={wireframe ? '#A3E635' : '#cbd5e1'}
            roughness={0.85}
            wireframe={wireframe}
          />
        </RoundedBox>

        {/* Midsole AIR raised trim bar */}
        <mesh position={[-0.78, -0.36, 0.502]}>
          <boxGeometry args={[0.42, 0.08, 0.015]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={wireframe ? 0.8 : 0.18} />
        </mesh>

        {/* Sole Stitching Line (both sides) */}
        {sideStitchXs.map((x) => (
          <group key={x}>
            <mesh position={[x, -0.25, 0.495]}>
              <boxGeometry args={[0.09, 0.02, 0.015]} />
              <meshStandardMaterial
                color={wireframe ? '#A3E635' : '#0f766e'}
                emissive={wireframe ? '#BEF264' : '#84CC16'}
                emissiveIntensity={wireframe ? 0.9 : 0.35}
              />
            </mesh>
            <mesh position={[x, -0.25, -0.495]}>
              <boxGeometry args={[0.09, 0.02, 0.015]} />
              <meshStandardMaterial
                color={wireframe ? '#A3E635' : '#0f766e'}
                emissive={wireframe ? '#BEF264' : '#84CC16'}
                emissiveIntensity={wireframe ? 0.9 : 0.35}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Main Leather Upper */}
      <group ref={upperRef}>
        <mesh geometry={upperGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color={leatherColor}
            roughness={wireframe ? 0.4 : 0.48}
            metalness={0.04}
            wireframe={wireframe}
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.45 : 0}
          />
        </mesh>

        {/* Collar Inner Lining Cavity */}
        <RoundedBox args={[0.78, 0.24, 0.62]} radius={0.12} smoothness={4} position={[-0.68, 0.42, 0]}>
          <meshStandardMaterial color={wireframe ? '#A3E635' : '#1e293b'} roughness={0.9} wireframe={wireframe} />
        </RoundedBox>

        {/* Toe-box perforations */}
        {perforations.map(([px, pz], idx) => (
          <mesh key={idx} position={[px, 0.268, pz]} rotation={[-Math.PI / 2, 0, -0.1]}>
            <circleGeometry args={[0.019, 12]} />
            <meshStandardMaterial
              color={wireframe ? '#BEF264' : '#0f172a'}
              emissive={wireframe ? '#A3E635' : '#000000'}
              emissiveIntensity={wireframe ? 0.8 : 0}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>

      {/* Lateral & Medial Swoosh / Logo Zone */}
      <mesh
        ref={swooshLRef}
        geometry={swooshGeo}
        position={[-0.14, 0.08, 0.455]}
        scale={[0.88, 0.82, 1]}
        castShadow
      >
        <meshStandardMaterial
          color={accentColor}
          metalness={0.25}
          roughness={0.32}
          wireframe={wireframe}
          emissive={accentColor}
          emissiveIntensity={wireframe ? 0.85 : 0.22}
        />
      </mesh>
      <mesh
        ref={swooshRRef}
        geometry={swooshGeo}
        position={[-0.14, 0.08, -0.455]}
        rotation={[0, Math.PI, 0]}
        scale={[0.88, 0.82, 1]}
        castShadow
      >
        <meshStandardMaterial
          color={accentColor}
          metalness={0.25}
          roughness={0.32}
          wireframe={wireframe}
          emissive={accentColor}
          emissiveIntensity={wireframe ? 0.85 : 0.22}
        />
      </mesh>

      {/* Heel Tab */}
      <group ref={heelTabRef}>
        <RoundedBox
          args={[0.16, 0.36, 0.6]}
          radius={0.07}
          smoothness={4}
          position={[-1.24, 0.34, 0]}
          rotation={[0, 0, 0.24]}
          castShadow
        >
          <meshStandardMaterial
            color={accentColor}
            roughness={0.4}
            wireframe={wireframe}
            emissive={accentColor}
            emissiveIntensity={wireframe ? 0.7 : 0.2}
          />
        </RoundedBox>
        {/* Embossed Logo Line on Heel Tab */}
        <mesh position={[-1.33, 0.36, 0]} rotation={[0, -Math.PI / 2, 0.24]}>
          <planeGeometry args={[0.34, 0.09]} />
          <meshStandardMaterial
            color="#f8fafc"
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.8 : 0}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Tongue, Size Tag & Criss-Cross Laces */}
      <group ref={tongueRef}>
        <RoundedBox
          args={[0.56, 0.32, 0.44]}
          radius={0.08}
          smoothness={4}
          position={[-0.1, 0.54, 0]}
          rotation={[0, 0, 0.62]}
          castShadow
        >
          <meshStandardMaterial
            color={leatherColor}
            roughness={0.55}
            wireframe={wireframe}
            emissive={wireframe ? '#A3E635' : '#000000'}
            emissiveIntensity={wireframe ? 0.35 : 0}
          />
        </RoundedBox>
        {/* Tongue brand tag */}
        <mesh position={[-0.22, 0.69, 0]} rotation={[0, Math.PI / 2, 0.62]}>
          <planeGeometry args={[0.26, 0.14]} />
          <meshStandardMaterial color="#0f172a" emissive="#A3E635" emissiveIntensity={0.35} side={THREE.DoubleSide} />
        </mesh>

        {/* Laces */}
        {[0, 1, 2, 3, 4].map((idx) => {
          const lx = 0.04 + idx * 0.125;
          const ly = 0.57 - idx * 0.068;
          return (
            <group key={idx} position={[lx, ly, 0]} rotation={[0, 0, -0.5]}>
              <RoundedBox args={[0.075, 0.032, 0.46]} radius={0.012} smoothness={2}>
                <meshStandardMaterial
                  color={wireframe ? '#BEF264' : '#f8fafc'}
                  roughness={0.6}
                  wireframe={wireframe}
                />
              </RoundedBox>
            </group>
          );
        })}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Procedural Titanium Smartwatch (Apple Watch Ultra 2 inspired)           */
/* -------------------------------------------------------------------------- */

function SmartwatchModel({ wireframe, exploded }: ProceduralProps) {
  const screenRef = useRef<THREE.Group>(null);
  const crownRef = useRef<THREE.Group>(null);
  const actionRef = useRef<THREE.Group>(null);
  const backSensorRef = useRef<THREE.Group>(null);
  const topStrapRef = useRef<THREE.Mesh>(null);
  const bottomStrapRef = useRef<THREE.Mesh>(null);

  const titanium = wireframe ? getBlueprintColor() : '#a6adb5';
  const orangeAccent = wireframe ? '#A3E635' : '#f97316';

  useFrame((state, delta) => {
    const t = Math.min(1, delta * 5.2);
    const pulse = 0.75 + Math.sin(state.clock.getElapsedTime() * 3.0) * 0.25;

    lerpGroup(screenRef, 0, 0, exploded ? 0.46 : 0.24, t);
    lerpGroup(crownRef, exploded ? 1.18 : 0.84, 0.22, 0, t);
    lerpGroup(actionRef, exploded ? -1.16 : -0.78, 0.08, 0, t);
    lerpGroup(backSensorRef, 0, 0, exploded ? -0.66 : -0.25, t);

    if (topStrapRef.current) {
      topStrapRef.current.position.y = THREE.MathUtils.lerp(
        topStrapRef.current.position.y,
        exploded ? 1.68 : 1.24,
        t,
      );
    }
    if (bottomStrapRef.current) {
      bottomStrapRef.current.position.y = THREE.MathUtils.lerp(
        bottomStrapRef.current.position.y,
        exploded ? -1.68 : -1.24,
        t,
      );
    }

    if (backSensorRef.current) {
      const led = backSensorRef.current.getObjectByName('optical-ring') as THREE.Mesh | undefined;
      if (led) {
        (led.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 * pulse;
      }
    }
  });

  return (
    <group position={[0, 0.05, 0]}>
      {/* Main Titanium Case Chassis */}
      <RoundedBox args={[1.56, 1.84, 0.48]} radius={0.32} smoothness={6} castShadow receiveShadow>
        <meshStandardMaterial
          color={titanium}
          metalness={wireframe ? 0.2 : 0.88}
          roughness={wireframe ? 0.4 : 0.28}
          wireframe={wireframe}
          emissive={wireframe ? '#A3E635' : '#000000'}
          emissiveIntensity={wireframe ? 0.45 : 0}
        />
      </RoundedBox>

      {/* Top & Bottom Textured Straps */}
      <mesh ref={topStrapRef} position={[0, 1.24, -0.02]} castShadow>
        <boxGeometry args={[1.02, 0.82, 0.14]} />
        <meshStandardMaterial
          color={wireframe ? '#A3E635' : '#334155'}
          roughness={0.85}
          wireframe={wireframe}
        />
      </mesh>
      <mesh ref={bottomStrapRef} position={[0, -1.24, -0.02]} castShadow>
        <boxGeometry args={[1.02, 0.82, 0.14]} />
        <meshStandardMaterial
          color={wireframe ? '#A3E635' : '#334155'}
          roughness={0.85}
          wireframe={wireframe}
        />
      </mesh>

      {/* Front Raised Titanium Bezel & Sapphire Crystal Display */}
      <group ref={screenRef} position={[0, 0, 0.24]}>
        <RoundedBox args={[1.48, 1.76, 0.09]} radius={0.28} smoothness={5} castShadow>
          <meshStandardMaterial
            color={titanium}
            metalness={0.9}
            roughness={0.22}
            wireframe={wireframe}
          />
        </RoundedBox>
        {/* Flat Sapphire Glass Display */}
        <RoundedBox args={[1.32, 1.6, 0.04]} radius={0.22} smoothness={4} position={[0, 0, 0.042]}>
          <meshStandardMaterial
            color={wireframe ? '#050b0e' : '#03070b'}
            metalness={0.5}
            roughness={0.05}
            wireframe={wireframe}
          />
        </RoundedBox>
        {/* Minimalist Trustmark Wayfinder Ring on Screen */}
        <mesh position={[0, 0.06, 0.066]}>
          <ringGeometry args={[0.42, 0.455, 48]} />
          <meshBasicMaterial color="#A3E635" transparent opacity={0.85} />
        </mesh>
        <mesh position={[0, 0.06, 0.066]}>
          <ringGeometry args={[0.29, 0.305, 48]} />
          <meshBasicMaterial color="#A3E635" transparent opacity={0.65} />
        </mesh>
        {/* Hour / Compass Tick Marks */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const angle = (i * Math.PI) / 4;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.365, 0.06 + Math.sin(angle) * 0.365, 0.067]}
              rotation={[0, 0, angle]}
            >
              <planeGeometry args={[0.065, 0.018]} />
              <meshBasicMaterial color={i % 2 === 0 ? '#A3E635' : '#BEF264'} />
            </mesh>
          );
        })}
        {/* Watch Hands */}
        <mesh position={[0.08, 0.14, 0.068]} rotation={[0, 0, -0.7]}>
          <planeGeometry args={[0.024, 0.28]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[-0.08, 0.12, 0.069]} rotation={[0, 0, 0.95]}>
          <planeGeometry args={[0.018, 0.36]} />
          <meshBasicMaterial color="#f97316" />
        </mesh>
      </group>

      {/* Right Side Digital Crown + Guard + Side Button */}
      <group ref={crownRef} position={[0.84, 0.22, 0]}>
        {/* Guard Rail */}
        <RoundedBox args={[0.16, 0.92, 0.38]} radius={0.07} smoothness={4} position={[-0.05, -0.18, 0]} castShadow>
          <meshStandardMaterial color={titanium} metalness={0.88} roughness={0.26} wireframe={wireframe} />
        </RoundedBox>
        {/* Knurled Digital Crown Cylinder */}
        <mesh position={[0.09, 0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.19, 0.19, 0.18, 28]} />
          <meshStandardMaterial color={metalColorForWatch(wireframe)} metalness={0.92} roughness={0.32} wireframe={wireframe} />
        </mesh>
        {/* Signature International Orange Groove Ring */}
        <mesh position={[0.155, 0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.155, 0.022, 12, 32]} />
          <meshStandardMaterial
            color={orangeAccent}
            emissive={orangeAccent}
            emissiveIntensity={wireframe ? 0.9 : 0.45}
            roughness={0.3}
          />
        </mesh>
        {/* Flush Side Button */}
        <RoundedBox args={[0.07, 0.36, 0.15]} radius={0.025} smoothness={3} position={[0.05, -0.38, 0]}>
          <meshStandardMaterial color={titanium} metalness={0.9} roughness={0.2} wireframe={wireframe} />
        </RoundedBox>
      </group>

      {/* Left Side Action Button & Siren Grille */}
      <group ref={actionRef} position={[-0.78, 0.08, 0]}>
        {/* Orange Action Button */}
        <RoundedBox args={[0.1, 0.44, 0.16]} radius={0.03} smoothness={3} position={[-0.03, -0.22, 0]} castShadow>
          <meshStandardMaterial
            color={orangeAccent}
            emissive={orangeAccent}
            emissiveIntensity={wireframe ? 0.85 : 0.38}
            roughness={0.32}
            wireframe={wireframe}
          />
        </RoundedBox>
        {/* Dual Siren Vent Grille Holes */}
        {[0.2, 0.3, 0.4, 0.5].map((y) => (
          <group key={y}>
            <mesh position={[-0.008, y, 0.055]} rotation={[0, -Math.PI / 2, 0]}>
              <circleGeometry args={[0.028, 12]} />
              <meshStandardMaterial color="#050b0e" />
            </mesh>
            <mesh position={[-0.008, y, -0.055]} rotation={[0, -Math.PI / 2, 0]}>
              <circleGeometry args={[0.028, 12]} />
              <meshStandardMaterial color="#050b0e" />
            </mesh>
          </group>
        ))}
      </group>

      {/* Bottom Ceramic Back & Optical Sensor Array */}
      <group ref={backSensorRef} position={[0, 0, -0.25]} rotation={[0, Math.PI, 0]}>
        <RoundedBox args={[1.38, 1.66, 0.06]} radius={0.25} smoothness={4}>
          <meshStandardMaterial color={wireframe ? '#A3E635' : '#334155'} metalness={0.6} roughness={0.35} wireframe={wireframe} />
        </RoundedBox>
        {/* Raised Optical Ceramic Dome */}
        <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.48, 0.52, 0.06, 36]} />
          <meshStandardMaterial color={wireframe ? '#A3E635' : '#090d12'} metalness={0.4} roughness={0.08} wireframe={wireframe} />
        </mesh>
        {/* Glowing Photodiode LED Ring */}
        <mesh name="optical-ring" position={[0, 0, 0.072]}>
          <ringGeometry args={[0.21, 0.255, 36]} />
          <meshStandardMaterial color="#BEF264" emissive="#BEF264" emissiveIntensity={1.5} side={THREE.DoubleSide} />
        </mesh>
        {/* 4 Optical Lenses */}
        {[0, 1, 2, 3].map((i) => {
          const angle = (i * Math.PI) / 2 + Math.PI / 4;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.13, Math.sin(angle) * 0.13, 0.074]}>
              <circleGeometry args={[0.048, 16]} />
              <meshStandardMaterial color="#A3E635" emissive="#A3E635" emissiveIntensity={0.8} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
        {/* 4 Corner Titanium Pentalobe Screws */}
        {[
          [-0.48, 0.62],
          [0.48, 0.62],
          [-0.48, -0.62],
          [0.48, -0.62],
        ].map(([sx, sy], i) => (
          <mesh key={i} position={[sx, sy, 0.035]}>
            <circleGeometry args={[0.042, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.18} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function metalColorForWatch(wireframe: boolean): string {
  return wireframe ? '#BEF264' : '#c0c7ce';
}

/* -------------------------------------------------------------------------- */
/* 4. Procedural Glowing 3D TRUSTMARK Verification Shield (Hero)              */
/* -------------------------------------------------------------------------- */

function ShieldModel({ wireframe, exploded }: ProceduralProps) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const scanBarRef = useRef<THREE.Mesh>(null);
  const frameRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);
  const checkRef = useRef<THREE.Group>(null);

  const shieldOuterGeo = useDisposedGeometry(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.48);
    s.quadraticCurveTo(0.62, 1.32, 1.18, 1.12);
    s.quadraticCurveTo(1.22, -0.15, 0.72, -0.82);
    s.quadraticCurveTo(0.36, -1.24, 0, -1.48);
    s.quadraticCurveTo(-0.36, -1.24, -0.72, -0.82);
    s.quadraticCurveTo(-1.22, -0.15, -1.18, 1.12);
    s.quadraticCurveTo(-0.62, 1.32, 0, 1.48);

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 5,
    });
    geo.translate(0, 0, -0.12);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const shieldCoreGeo = useDisposedGeometry(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.24);
    s.quadraticCurveTo(0.5, 1.1, 0.96, 0.93);
    s.quadraticCurveTo(0.99, -0.12, 0.57, -0.66);
    s.quadraticCurveTo(0.28, -1.0, 0, -1.22);
    s.quadraticCurveTo(-0.28, -1.0, -0.57, -0.66);
    s.quadraticCurveTo(-0.99, -0.12, -0.96, 0.93);
    s.quadraticCurveTo(-0.5, 1.1, 0, 1.24);

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -0.07);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const checkGeo = useDisposedGeometry(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.46, 0.04);
    s.lineTo(-0.31, 0.19);
    s.lineTo(-0.1, -0.03);
    s.lineTo(0.38, 0.45);
    s.lineTo(0.53, 0.3);
    s.lineTo(-0.1, -0.34);
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -0.06);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame((state, delta) => {
    const elapsed = state.clock.getElapsedTime();
    const t = Math.min(1, delta * 5);

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = elapsed * 0.28;
      outerRingRef.current.rotation.x = Math.sin(elapsed * 0.4) * 0.18;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = -elapsed * 0.42;
      innerRingRef.current.rotation.y = Math.cos(elapsed * 0.35) * 0.22;
    }
    if (scanBarRef.current) {
      scanBarRef.current.position.y = Math.sin(elapsed * 1.4) * 1.05;
    }

    lerpGroup(frameRef, 0, 0, exploded ? -0.34 : 0, t);
    lerpGroup(coreRef, 0, 0, exploded ? 0.12 : 0.1, t);
    lerpGroup(checkRef, 0, 0.06, exploded ? 0.68 : 0.22, t);
  });

  return (
    <Float speed={1.8} rotationIntensity={0.22} floatIntensity={0.35}>
      <group>
          {/* Outer Shield Frame */}
        <group ref={frameRef}>
          <mesh geometry={shieldOuterGeo} castShadow receiveShadow>
            <meshStandardMaterial
              color={wireframe ? '#A3E635' : '#0F172A'}
              metalness={wireframe ? 0.3 : 0.85}
              roughness={wireframe ? 0.35 : 0.22}
              emissive={wireframe ? '#A3E635' : '#365314'}
              emissiveIntensity={wireframe ? 0.65 : 0.35}
              wireframe={wireframe}
            />
          </mesh>
        </group>

        {/* Inner Translucent Obsidian / Cobalt Glass Core */}
        <group ref={coreRef}>
          <mesh geometry={shieldCoreGeo}>
            <meshPhysicalMaterial
              color={wireframe ? '#BEF264' : '#365314'}
              emissive="#84CC16"
              emissiveIntensity={wireframe ? 0.5 : 0.32}
              metalness={0.25}
              roughness={0.12}
              transmission={wireframe ? 0 : 0.25}
              transparent
              opacity={wireframe ? 0.55 : 0.92}
              wireframe={wireframe}
            />
          </mesh>
          {/* Sweeping Laser Verification Scan Line */}
          <mesh ref={scanBarRef} position={[0, 0, 0.13]}>
            <boxGeometry args={[1.62, 0.032, 0.025]} />
            <meshBasicMaterial color="#BEF264" transparent opacity={0.9} />
          </mesh>
        </group>

        {/* Extruded 3D Verification Checkmark */}
        <group ref={checkRef}>
          <mesh geometry={checkGeo} castShadow>
            <meshStandardMaterial
              color="#BEF264"
              emissive="#BEF264"
              emissiveIntensity={1.25}
              metalness={0.35}
              roughness={0.15}
              wireframe={wireframe}
            />
          </mesh>
        </group>

        {/* Concentric Orbital Telemetry Rings */}
        <mesh ref={outerRingRef}>
          <torusGeometry args={[1.82, 0.018, 12, 96]} />
          <meshStandardMaterial
            color="#A3E635"
            emissive="#BEF264"
            emissiveIntensity={1.2}
            metalness={0.6}
            roughness={0.2}
          />
        </mesh>
        <mesh ref={innerRingRef}>
          <torusGeometry args={[1.56, 0.012, 12, 96]} />
          <meshStandardMaterial
            color="#A3E635"
            emissive="#84CC16"
            emissiveIntensity={1.35}
            metalness={0.5}
            roughness={0.2}
          />
        </mesh>
      </group>
    </Float>
  );
}

/* -------------------------------------------------------------------------- */
/* Universal Custom 3D Loader (.GLB / .GLTF / .OBJ / .STL)                    */
/* -------------------------------------------------------------------------- */

function extractGeometryStatsFromObject(
  root: THREE.Object3D,
  format: CustomModelFormat,
  originalHasNormals?: boolean,
): ExtractedModelStats {
  let vertices = 0;
  let triangles = 0;
  let meshes = 0;
  let meshesWithNormals = 0;
  let meshesWithUvs = 0;
  const textureUuids = new Set<string>();
  const materialUuids = new Set<string>();
  const meshNames: string[] = [];

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    meshes += 1;
    if (mesh.name && meshNames.length < 8 && !meshNames.includes(mesh.name)) {
      meshNames.push(mesh.name.slice(0, 48));
    }
    const geo = mesh.geometry;
    if (geo) {
      const pos = geo.getAttribute('position');
      if (pos) {
        vertices += pos.count;
        const idx = geo.getIndex();
        triangles += idx ? Math.round(idx.count / 3) : Math.round(pos.count / 3);
      }
      const normal = geo.getAttribute('normal');
      if (normal && normal.count > 0) {
        meshesWithNormals += 1;
      }
      const uv = geo.getAttribute('uv');
      if (uv && uv.count > 0) {
        meshesWithUvs += 1;
      }
    }

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!mat) continue;
      if (mat.uuid) materialUuids.add(mat.uuid);
      const m = mat as unknown as Record<string, unknown>;
      for (const texKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        const tex = m[texKey];
        if (tex && typeof tex === 'object' && 'uuid' in tex && typeof (tex as THREE.Texture).uuid === 'string') {
          textureUuids.add((tex as THREE.Texture).uuid);
        }
      }
    }
  });

  const width = Number(Math.max(0, size.x).toFixed(2));
  const height = Number(Math.max(0, size.y).toFixed(2));
  const depth = Number(Math.max(0, size.z).toFixed(2));
  const hasNormals =
    originalHasNormals !== undefined ? originalHasNormals : meshes > 0 && meshesWithNormals === meshes;

  return {
    format,
    vertices,
    triangles,
    meshes,
    materialCount: materialUuids.size,
    meshNames,
    textures: textureUuids.size,
    hasTextures: textureUuids.size > 0,
    hasNormals,
    hasUVs: meshes > 0 && meshesWithUvs > 0,
    boundingBox: { width, height, depth },
    dimensionsLabel: `${width.toFixed(2)} × ${height.toFixed(2)} × ${depth.toFixed(2)} units`,
  };
}

function applyWireframeOverride(root: THREE.Object3D, wireframe: boolean) {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (mat && 'wireframe' in mat) {
        const stdMat = mat as THREE.MeshStandardMaterial;
        if (!stdMat.userData.__origColor && stdMat.color) {
          stdMat.userData.__origColor = stdMat.color.clone();
          stdMat.userData.__origEmissive = stdMat.emissive?.clone() ?? new THREE.Color('#000000');
          stdMat.userData.__origEmissiveIntensity = stdMat.emissiveIntensity ?? 0;
        }
        stdMat.wireframe = wireframe;
        if (wireframe) {
          stdMat.color.set('#A3E635');
          if (stdMat.emissive) {
            stdMat.emissive.set('#BEF264');
            stdMat.emissiveIntensity = 0.55;
          }
        } else if (stdMat.userData.__origColor) {
          stdMat.color.copy(stdMat.userData.__origColor);
          if (stdMat.emissive && stdMat.userData.__origEmissive) {
            stdMat.emissive.copy(stdMat.userData.__origEmissive);
            stdMat.emissiveIntensity = stdMat.userData.__origEmissiveIntensity ?? 0;
          }
        }
        stdMat.needsUpdate = true;
      }
    }
  });
}

interface UniversalModelLoaderProps {
  url: string;
  format: CustomModelFormat;
  wireframe: boolean;
  exploded: boolean;
  onStats?: (stats: ExtractedModelStats) => void;
  onError?: (message: string) => void;
  onLoaded?: () => void;
}

function UniversalModelLoader({
  url,
  format,
  wireframe,
  exploded,
  onStats,
  onError,
  onLoaded,
}: UniversalModelLoaderProps) {
  const [loadedRoot, setLoadedRoot] = useState<THREE.Object3D | null>(null);
  const baseOffsetsRef = useRef<Map<THREE.Object3D, THREE.Vector3>>(new Map());
  const dirOffsetsRef = useRef<Map<THREE.Object3D, THREE.Vector3>>(new Map());

  useEffect(() => {
    let cancelled = false;
    let mountedObject: THREE.Object3D | null = null;
    setLoadedRoot(null);
    baseOffsetsRef.current.clear();
    dirOffsetsRef.current.clear();

    const finalizeObject = (rawRoot: THREE.Object3D, explicitHasNormals?: boolean) => {
      if (cancelled) return;

      // Extract original stats BEFORE scaling so CAD dimensions stay accurate
      const stats = extractGeometryStatsFromObject(rawRoot, format, explicitHasNormals);

      // Auto-center and auto-scale so ANY 3D model fits cleanly in the studio viewport
      const box = new THREE.Box3().setFromObject(rawRoot);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.0001);
      const scale = 2.5 / maxDim;

      const wrapper = new THREE.Group();
      rawRoot.position.sub(center);
      wrapper.add(rawRoot);
      wrapper.scale.setScalar(scale);

      wrapper.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.geometry && !mesh.geometry.getAttribute('normal')) {
          mesh.geometry.computeVertexNormals();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
        const meshBox = new THREE.Box3().setFromObject(mesh);
        const meshCenter = meshBox.getCenter(new THREE.Vector3());
        const dir =
          meshCenter.lengthSq() > 0.0001 ? meshCenter.normalize() : new THREE.Vector3(0, 1, 0);
        baseOffsetsRef.current.set(mesh, mesh.position.clone());
        dirOffsetsRef.current.set(mesh, dir);
      });

      mountedObject = wrapper;
      setLoadedRoot(wrapper);
      onStats?.(stats);
      onLoaded?.();
    };

    const failLoad = (err: unknown) => {
      if (cancelled) return;
      const msg =
        err instanceof Error ? err.message : `Failed to parse .${format.toUpperCase()} model.`;
      onError?.(msg);
    };

    if (format === 'glb' || format === 'gltf') {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => finalizeObject(gltf.scene),
        undefined,
        failLoad,
      );
    } else if (format === 'obj') {
      const loader = new OBJLoader();
      loader.load(
        url,
        (objGroup) => {
          objGroup.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.material = new THREE.MeshStandardMaterial({
                color: '#cbd5e1',
                metalness: 0.35,
                roughness: 0.42,
              });
            }
          });
          finalizeObject(objGroup);
        },
        undefined,
        failLoad,
      );
    } else if (format === 'stl') {
      const loader = new STLLoader();
      loader.load(
        url,
        (geometry) => {
          const hadNormals = Boolean(geometry.getAttribute('normal')?.count);
          if (!hadNormals) {
            geometry.computeVertexNormals();
          }
          const material = new THREE.MeshStandardMaterial({
            color: '#94a3b8',
            metalness: 0.55,
            roughness: 0.32,
          });
          const mesh = new THREE.Mesh(geometry, material);
          const group = new THREE.Group();
          group.add(mesh);
          finalizeObject(group, hadNormals);
        },
        undefined,
        failLoad,
      );
    }

    return () => {
      cancelled = true;
      if (mountedObject) {
        mountedObject.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) mat?.dispose();
          }
        });
      }
    };
  }, [format, onError, onLoaded, onStats, url]);

  useEffect(() => {
    if (loadedRoot) {
      applyWireframeOverride(loadedRoot, wireframe);
    }
  }, [loadedRoot, wireframe]);

  useFrame((_state, delta) => {
    if (!loadedRoot) return;
    const t = Math.min(1, delta * 5);
    baseOffsetsRef.current.forEach((basePos, obj) => {
      const dir = dirOffsetsRef.current.get(obj);
      const mult = exploded ? 0.36 : 0;
      obj.position.x = THREE.MathUtils.lerp(obj.position.x, basePos.x + (dir?.x ?? 0) * mult, t);
      obj.position.y = THREE.MathUtils.lerp(obj.position.y, basePos.y + (dir?.y ?? 0) * mult, t);
      obj.position.z = THREE.MathUtils.lerp(obj.position.z, basePos.z + (dir?.z ?? 0) * mult, t);
    });
  });

  if (!loadedRoot) {
    return null;
  }

  return <primitive object={loadedRoot} />;
}

/* -------------------------------------------------------------------------- */
/* External GLB/GLTF Model Loader                                             */
/* -------------------------------------------------------------------------- */

interface ExternalGltfModelProps {
  url: string;
  wireframe: boolean;
  exploded: boolean;
  onLoaded?: () => void;
}

function ExternalGltfModel({ url, wireframe, exploded, onLoaded }: ExternalGltfModelProps) {
  const gltf = useGLTF(url);
  const clonedScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const baseOffsetsRef = useRef<Map<THREE.Object3D, THREE.Vector3>>(new Map());
  const dirOffsetsRef = useRef<Map<THREE.Object3D, THREE.Vector3>>(new Map());

  useEffect(() => {
    // Normalize scale & center model nicely inside a 2.6-unit bounding box
    const box = new THREE.Box3().setFromObject(clonedScene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 2.6 / maxDim;

    clonedScene.scale.setScalar(scale);
    clonedScene.position.sub(center.multiplyScalar(scale));

    baseOffsetsRef.current.clear();
    dirOffsetsRef.current.clear();

    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Clone materials so wireframe overrides never leak into shared cache
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
        const meshBox = new THREE.Box3().setFromObject(mesh);
        const meshCenter = meshBox.getCenter(new THREE.Vector3());
        const dir = meshCenter.lengthSq() > 0.0001 ? meshCenter.normalize() : new THREE.Vector3(0, 1, 0);
        baseOffsetsRef.current.set(mesh, mesh.position.clone());
        dirOffsetsRef.current.set(mesh, dir);
      }
    });

    onLoaded?.();
  }, [clonedScene, onLoaded]);

  useEffect(() => {
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of materials) {
          if ('wireframe' in mat) {
            const stdMat = mat as THREE.MeshStandardMaterial;
            if (!stdMat.userData.__origColor && stdMat.color) {
              stdMat.userData.__origColor = stdMat.color.clone();
              stdMat.userData.__origEmissive = stdMat.emissive?.clone() ?? new THREE.Color('#000000');
              stdMat.userData.__origEmissiveIntensity = stdMat.emissiveIntensity ?? 0;
            }
            stdMat.wireframe = wireframe;
            if (wireframe) {
              stdMat.color.set('#A3E635');
              if (stdMat.emissive) {
                stdMat.emissive.set('#BEF264');
                stdMat.emissiveIntensity = 0.55;
              }
            } else if (stdMat.userData.__origColor) {
              stdMat.color.copy(stdMat.userData.__origColor);
              if (stdMat.emissive && stdMat.userData.__origEmissive) {
                stdMat.emissive.copy(stdMat.userData.__origEmissive);
                stdMat.emissiveIntensity = stdMat.userData.__origEmissiveIntensity ?? 0;
              }
            }
            stdMat.needsUpdate = true;
          }
        }
      }
    });
  }, [clonedScene, wireframe]);

  useFrame((_state, delta) => {
    const t = Math.min(1, delta * 5);
    baseOffsetsRef.current.forEach((basePos, obj) => {
      const dir = dirOffsetsRef.current.get(obj);
      const mult = exploded ? 0.38 : 0;
      const targetX = basePos.x + (dir?.x ?? 0) * mult;
      const targetY = basePos.y + (dir?.y ?? 0) * mult;
      const targetZ = basePos.z + (dir?.z ?? 0) * mult;
      obj.position.x = THREE.MathUtils.lerp(obj.position.x, targetX, t);
      obj.position.y = THREE.MathUtils.lerp(obj.position.y, targetY, t);
      obj.position.z = THREE.MathUtils.lerp(obj.position.z, targetZ, t);
    });
  });

  return <primitive object={clonedScene} />;
}

/* -------------------------------------------------------------------------- */
/* Hotspot 3D Pins + Active Highlight Ring                                    */
/* -------------------------------------------------------------------------- */

interface HotspotMarkerProps {
  hotspot: ViewerHotspot;
  index: number;
  active: boolean;
  exploded: boolean;
  wireframe: boolean;
  onSelect: (hotspot: ViewerHotspot, worldPos: [number, number, number]) => void;
}

function HotspotMarker({ hotspot, index, active, exploded, wireframe, onSelect }: HotspotMarkerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  const targetPos: [number, number, number] = useMemo(() => {
    if (!exploded || !hotspot.explodedOffset) return hotspot.position;
    return [
      hotspot.position[0] + hotspot.explodedOffset[0],
      hotspot.position[1] + hotspot.explodedOffset[1],
      hotspot.position[2] + hotspot.explodedOffset[2],
    ];
  }, [exploded, hotspot.explodedOffset, hotspot.position]);

  useFrame((state, delta) => {
    lerpGroup(groupRef, targetPos[0], targetPos[1], targetPos[2], Math.min(1, delta * 5.2));
    if (pulseRef.current) {
      const wave = 1 + Math.sin(state.clock.getElapsedTime() * 4) * 0.25;
      pulseRef.current.scale.setScalar(active ? wave * 1.25 : wave);
    }
  });

  return (
    <group ref={groupRef} position={hotspot.position}>
      {/* Glowing 3D Anchor Sphere & Cobalt Pulse Ring */}
      <mesh>
        <sphereGeometry args={[active ? 0.068 : 0.052, 16, 16]} />
        <meshStandardMaterial
          color={active ? '#BEF264' : '#84CC16'}
          emissive={active ? '#A3E635' : '#A3E635'}
          emissiveIntensity={active ? 2.1 : 1.5}
        />
      </mesh>
      <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.075, 0.115, 24]} />
        <meshBasicMaterial
          color={active ? '#BEF264' : '#A3E635'}
          transparent
          opacity={active ? 0.9 : 0.55}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Interactive HTML Pin Button — Crisp White Pills with Cobalt Pulse Dot */}
      <Html center zIndexRange={[10, 0]} style={{ pointerEvents: 'auto' }}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(hotspot, targetPos);
          }}
          aria-label={`Inspect ${hotspot.label}`}
          className={[
            'group flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-md backdrop-blur-md transition-all duration-200',
            active
              ? 'scale-110 border-[#84CC16] bg-[#84CC16] text-white shadow-glow-cobalt'
              : wireframe
                ? 'border-[#A3E635]/55 bg-[#0B0F14]/90 text-[#D9F99D] hover:scale-105 hover:border-[#BEF264]'
                : 'border-slate-200/80 bg-white/95 text-[#1E293B] hover:scale-105 hover:border-[#84CC16] hover:text-[#3F6212]',
          ].join(' ')}
        >
          <span
            className={[
              'flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-bold',
              active
                ? 'bg-white text-[#84CC16]'
                : wireframe
                  ? 'bg-[#ECFCCB]0/30 text-[#D9F99D]'
                  : 'bg-[#ECFCCB] text-[#84CC16]',
            ].join(' ')}
          >
            {index + 1}
          </span>
          <span className="max-w-[120px] truncate">{hotspot.label}</span>
        </button>
      </Html>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Camera Rig for Smooth Reset & Hotspot Focus                                */
/* -------------------------------------------------------------------------- */

interface CameraRigProps {
  controlsRef: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
  desiredCameraPos: THREE.Vector3 | null;
  desiredTarget: THREE.Vector3 | null;
  onSettled: () => void;
}

function CameraRig({ controlsRef, desiredCameraPos, desiredTarget, onSettled }: CameraRigProps) {
  const { camera } = useThree();

  useFrame((_state, delta) => {
    if (!desiredCameraPos || !desiredTarget || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(desiredCameraPos, t);
    controlsRef.current.target.lerp(desiredTarget, t);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredCameraPos) < 0.03 &&
      controlsRef.current.target.distanceTo(desiredTarget) < 0.03
    ) {
      camera.position.copy(desiredCameraPos);
      controlsRef.current.target.copy(desiredTarget);
      controlsRef.current.update();
      onSettled();
    }
  });

  return null;
}

/* -------------------------------------------------------------------------- */
/* Procedural Fallback Switcher                                               */
/* -------------------------------------------------------------------------- */

function ProceduralModel({
  modelType,
  wireframe,
  exploded,
}: {
  modelType: ViewerModelType;
  wireframe: boolean;
  exploded: boolean;
}) {
  switch (modelType) {
    case 'sneaker':
      return <SneakerModel wireframe={wireframe} exploded={exploded} />;
    case 'smartwatch':
      return <SmartwatchModel wireframe={wireframe} exploded={exploded} />;
    case 'shield':
      return <ShieldModel wireframe={wireframe} exploded={exploded} />;
    case 'airpods':
    default:
      return <AirPodsModel wireframe={wireframe} exploded={exploded} />;
  }
}

/* -------------------------------------------------------------------------- */
/* Main Viewer3D Component                                                    */
/* -------------------------------------------------------------------------- */

export function Viewer3D({
  modelType = 'airpods',
  model3dUrl,
  customFileFormat = null,
  onModelStats,
  onSnapshot,
  onModelError,
  hotspots,
  selectedHotspotId,
  onHotspotSelect,
  height = '520px',
  className = '',
  autoRotate: initialAutoRotate,
  initialWireframe = false,
  initialExploded = false,
  showControls = true,
  showHotspots: initialShowHotspots,
  title,
  compact = false,
}: Viewer3DProps) {
  const { settings } = useSettings();
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestCustomStatsRef = useRef<ExtractedModelStats | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
    };
  }, []);

  const handleCustomModelStats = useCallback(
    (stats: ExtractedModelStats) => {
      latestCustomStatsRef.current = stats;
      onModelStats?.(stats);
      if (!onSnapshot) return;
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current);
      }
      requestAnimationFrame(() => {
        snapshotTimerRef.current = window.setTimeout(() => {
          const canvas = webglCanvasRef.current;
          if (!canvas || !latestCustomStatsRef.current) return;
          try {
            const snapshotDataUrl = canvas.toDataURL('image/png');
            if (snapshotDataUrl.startsWith('data:image/png;base64,')) {
              onSnapshot({
                snapshotDataUrl,
                meshStats: latestCustomStatsRef.current,
              });
            }
          } catch {
            // Ignore tainted canvas errors gracefully
          }
        }, 250);
      });
    },
    [onModelStats, onSnapshot],
  );
  const normalizedType = normalizeModelType(modelType);
  const resolvedHotspots = useMemo(
    () => (hotspots && hotspots.length > 0 ? hotspots : DEFAULT_HOTSPOTS[normalizedType]),
    [hotspots, normalizedType],
  );

  const effectiveAutoRotate =
    initialAutoRotate !== undefined ? initialAutoRotate : settings.autoRotate3D;

  const defaultPinsVisible =
    initialShowHotspots !== undefined
      ? initialShowHotspots
      : customFileFormat
        ? false
        : normalizedType !== 'shield'
          ? settings.showHotspots
          : Boolean(hotspots && hotspots.length > 0);

  const [wireframe, setWireframe] = useState(initialWireframe);
  const [exploded, setExploded] = useState(initialExploded);
  const [autoRotate, setAutoRotate] = useState(effectiveAutoRotate);
  const [pinsVisible, setPinsVisible] = useState(defaultPinsVisible);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'procedural' | 'glb'>(
    model3dUrl ? 'glb' : 'procedural',
  );
  const [contextLost, setContextLost] = useState(false);

  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const [camGoal, setCamGoal] = useState<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  const activeHotspotId =
    selectedHotspotId !== undefined ? selectedHotspotId : internalSelectedId;
  const activeHotspotIndex = resolvedHotspots.findIndex((h) => h.id === activeHotspotId);
  const activeHotspot = activeHotspotIndex >= 0 ? resolvedHotspots[activeHotspotIndex] : null;

  useEffect(() => {
    setAutoRotate(effectiveAutoRotate);
  }, [effectiveAutoRotate]);

  useEffect(() => {
    setPinsVisible(defaultPinsVisible);
  }, [defaultPinsVisible]);

  useEffect(() => {
    setSourceMode(model3dUrl ? 'glb' : 'procedural');
  }, [model3dUrl]);

  const prevModelTypeRef = useRef<ViewerModelType>(normalizedType);
  useEffect(() => {
    if (prevModelTypeRef.current === normalizedType) return;
    prevModelTypeRef.current = normalizedType;
    const camPos = DEFAULT_CAMERA[normalizedType];
    setCamGoal({
      pos: new THREE.Vector3(...camPos),
      target: new THREE.Vector3(0, 0, 0),
    });
  }, [normalizedType]);

  const clearGoal = useCallback(() => setCamGoal(null), []);

  const handleResetCamera = useCallback(() => {
    const camPos = DEFAULT_CAMERA[normalizedType];
    setCamGoal({
      pos: new THREE.Vector3(...camPos),
      target: new THREE.Vector3(0, 0, 0),
    });
  }, [normalizedType]);

  // Also ensure active camera distance feels great when toggling exploded view if needed.
  const handleToggleExploded = useCallback(() => {
    setExploded((prev) => !prev);
  }, []);

  const handleSelectHotspot = useCallback(
    (hotspot: ViewerHotspot, worldPos?: [number, number, number]) => {
      if (selectedHotspotId === undefined) {
        setInternalSelectedId(hotspot.id);
      }
      onHotspotSelect?.(hotspot);
      setAutoRotate(false);

      const pos = worldPos ?? hotspot.position;
      const target = new THREE.Vector3(pos[0] * 0.45, pos[1] * 0.45, pos[2] * 0.45);
      const viewDir = new THREE.Vector3(pos[0], pos[1] + 0.6, pos[2] + 1.2);
      if (viewDir.lengthSq() < 0.05) {
        viewDir.set(0, 0.8, 3.2);
      }
      const nextCam = viewDir.normalize().multiplyScalar(3.35).add(target);
      setCamGoal({ pos: nextCam, target });
    },
    [onHotspotSelect, selectedHotspotId],
  );

  const handleClosePopover = useCallback(() => {
    if (selectedHotspotId === undefined) {
      setInternalSelectedId(null);
    }
    onHotspotSelect?.(null);
  }, [onHotspotSelect, selectedHotspotId]);

  const handleStepHotspot = useCallback(
    (direction: -1 | 1) => {
      if (resolvedHotspots.length === 0) return;
      const current = activeHotspotIndex >= 0 ? activeHotspotIndex : 0;
      const nextIdx = (current + direction + resolvedHotspots.length) % resolvedHotspots.length;
      const next = resolvedHotspots[nextIdx];
      handleSelectHotspot(next);
    },
    [activeHotspotIndex, handleSelectHotspot, resolvedHotspots],
  );

  const handleFallbackError = useCallback(() => {
    setSourceMode('procedural');
  }, []);

  const handleGlbLoaded = useCallback(() => {
    setSourceMode('glb');
  }, []);

  const fallbackElement = (
    <ProceduralModel modelType={normalizedType} wireframe={wireframe} exploded={exploded} />
  );

  const displayTitle = title ?? MODEL_LABELS[normalizedType];

  return (
    <div
      className={[
        'relative w-full overflow-hidden rounded-2xl border transition-colors duration-300',
        wireframe
          ? 'border-[#A3E635]/40 bg-gradient-to-br from-[#0B0F14] via-[#101820] to-[#0B0F14] shadow-lg'
          : 'border-slate-200/80 bg-gradient-to-br from-[#EEF2F7] via-[#F4F7FB] to-[#F8FAFC] shadow-sm dark:border-slate-800 dark:from-[#0B1220] dark:via-[#0D1526] dark:to-[#0B0F14]',
        className,
      ].join(' ')}
      style={{ height }}
    >
      {/* Subtle Ambient Studio Glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: wireframe
            ? 'radial-gradient(circle at 50% 42%, rgba(59,130,246,0.2), transparent 64%)'
            : 'radial-gradient(circle at 50% 35%, rgba(219,234,254,0.42), transparent 62%)',
        }}
      />
      {wireframe && (
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(59,130,246,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.16) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      )}

      {/* Top HUD Bar */}
      {!compact && (
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-20 flex flex-wrap items-center justify-between gap-2">
          <div
            className={[
              'pointer-events-auto flex items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur-md shadow-sm',
              wireframe
                ? 'border-[#A3E635]/40 bg-[#0B0F14]/85 text-white'
                : 'border-slate-200/80 bg-white/90 text-[#1E293B] dark:border-slate-800 dark:bg-[#131A22]/90 dark:text-[#F8FAFC]',
            ].join(' ')}
          >
            <ShieldCheck className={`h-3.5 w-3.5 ${wireframe ? 'text-[#BEF264]' : 'text-[#84CC16] dark:text-[#A3E635]'}`} />
            <span className="text-xs font-semibold tracking-wide">{displayTitle}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={[
                'rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider backdrop-blur-md shadow-sm',
                wireframe
                  ? 'border-[#A3E635]/45 bg-[#A3E635]/15 text-[#D9F99D]'
                  : 'border-[#D9F99D] bg-[#ECFCCB]/95 text-[#3F6212] dark:border-[#A3E635]/30 dark:bg-[#A3E635]/15 dark:text-[#BEF264]',
              ].join(' ')}
            >
              {customFileFormat
                ? `${customFileFormat.toUpperCase()} Custom Model`
                : sourceMode === 'glb'
                  ? 'GLTF / GLB Asset'
                  : 'Procedural CAD'}
            </span>
            {wireframe && (
              <span className="rounded-full border border-[#A3E635]/50 bg-[#A3E635]/20 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ECFCCB] backdrop-blur-md">
                CAD Wireframe
              </span>
            )}
          </div>
        </div>
      )}

      {/* WebGL Context Loss Guard */}
      {contextLost ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <Box className="h-10 w-10 text-[#84CC16]" />
          <p className={`text-sm font-medium ${wireframe ? 'text-slate-100' : 'text-[#1E293B] dark:text-[#F8FAFC]'}`}>
            WebGL rendering context was paused.
          </p>
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="saas-btn-primary px-4 py-2 text-xs"
          >
            Reload 3D Viewer
          </button>
        </div>
      ) : (
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: DEFAULT_CAMERA[normalizedType], fov: 38, near: 0.1, far: 100 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: true,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            webglCanvasRef.current = canvas;
            canvas.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              setContextLost(true);
            });
          }}
          onPointerMissed={() => {
            if (activeHotspot) handleClosePopover();
          }}
        >
          {/* Bright Studio Lighting (100% offline Lightformers — zero CDN HDR fetches) */}
          <ambientLight intensity={wireframe ? 0.45 : 0.78} />
          <directionalLight
            position={[4.5, 6.5, 5]}
            intensity={wireframe ? 1.4 : 1.75}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0005}
          />
          <directionalLight
            position={[-4.5, 2.5, -3.5]}
            intensity={wireframe ? 0.75 : 0.6}
            color={wireframe ? '#BEF264' : '#D9F99D'}
          />
          <pointLight
            position={[0, -2.5, 2.5]}
            intensity={wireframe ? 0.55 : 0.35}
            color={wireframe ? '#A3E635' : '#FFFFFF'}
          />

          <Environment resolution={256} frames={1}>
            <Lightformer
              form="ring"
              intensity={1.6}
              color="#ECFCCB"
              position={[0, 6, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={10}
            />
            <Lightformer
              form="rect"
              intensity={2.2}
              color="#ffffff"
              position={[5, 3, 4]}
              rotation={[0, -Math.PI / 4, 0]}
              scale={[5, 3, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.3}
              color="#A3E635"
              position={[-6, 2, -2]}
              rotation={[0, Math.PI / 2, 0]}
              scale={[6, 3, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.0}
              color="#A3E635"
              position={[0, -3, 3]}
              rotation={[-Math.PI / 2, 0, 0]}
              scale={[8, 4, 1]}
            />
          </Environment>

          {/* Midnight Blueprint Floor Grid in CAD Wireframe Mode */}
          {wireframe && (
            <gridHelper
              args={[8, 24, '#A3E635', '#365314']}
              position={[0, -1.06, 0]}
            />
          )}

          {/* Active Model (Universal Upload Loader OR External GLB with Procedural Fallback) */}
          {model3dUrl && customFileFormat ? (
            <UniversalModelLoader
              url={model3dUrl}
              format={customFileFormat}
              wireframe={wireframe}
              exploded={exploded}
              onStats={handleCustomModelStats}
              onError={onModelError}
              onLoaded={handleGlbLoaded}
            />
          ) : model3dUrl ? (
            <ModelErrorBoundary
              resetKey={model3dUrl}
              fallback={fallbackElement}
              onError={handleFallbackError}
            >
              <Suspense fallback={fallbackElement}>
                <ExternalGltfModel
                  url={model3dUrl}
                  wireframe={wireframe}
                  exploded={exploded}
                  onLoaded={handleGlbLoaded}
                />
              </Suspense>
            </ModelErrorBoundary>
          ) : (
            fallbackElement
          )}

          {/* Clickable 3D Authenticity Hotspot Pins */}
          {pinsVisible &&
            resolvedHotspots.map((hotspot, index) => (
              <HotspotMarker
                key={hotspot.id}
                hotspot={hotspot}
                index={index}
                active={hotspot.id === activeHotspotId}
                exploded={exploded}
                wireframe={wireframe}
                onSelect={handleSelectHotspot}
              />
            ))}

          {/* Ground Contact Shadows */}
          {normalizedType !== 'shield' && (
            <ContactShadows
              position={[0, -1.05, 0]}
              opacity={wireframe ? 0.25 : 0.34}
              scale={6.5}
              blur={2.6}
              far={3.5}
              resolution={256}
              color={wireframe ? '#020608' : '#334155'}
            />
          )}

          {/* Smooth 360° Orbit Controls */}
          <OrbitControls
            ref={controlsRef}
            enableDamping
            dampingFactor={0.055}
            enablePan={false}
            autoRotate={autoRotate}
            autoRotateSpeed={1.35}
            minDistance={1.9}
            maxDistance={8.5}
            maxPolarAngle={Math.PI * 0.88}
            onStart={() => {
              clearGoal();
            }}
          />

          <CameraRig
            controlsRef={controlsRef}
            desiredCameraPos={camGoal?.pos ?? null}
            desiredTarget={camGoal?.target ?? null}
            onSettled={clearGoal}
          />
        </Canvas>
      )}

      {/* Authenticity Comparison Popover for Selected Hotspot */}
      {activeHotspot && (
        <div className="absolute right-4 top-16 z-30 w-[min(320px,calc(100%-2rem))] rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-xl shadow-slate-900/15 backdrop-blur-xl dark:border-slate-800 dark:bg-[#131A22]/95">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#84CC16] font-mono text-xs font-bold text-white">
                {activeHotspotIndex + 1}
              </span>
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#84CC16] dark:text-[#BEF264]">
                  Authenticity Zone
                </p>
                <h4 className="text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  {activeHotspot.label}
                </h4>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClosePopover}
              aria-label="Close hotspot popover"
              className="rounded-lg p-1 text-[#64748B] transition hover:bg-slate-100 hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {activeHotspot.checkTip}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 dark:border-emerald-500/30 dark:bg-emerald-500/15">
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                GENUINE CUE
              </div>
              <div className="mt-0.5 text-[#334155] dark:text-slate-300">
                Matches CAD tolerance &amp; crisp seam
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-2 dark:border-rose-500/30 dark:bg-rose-500/15">
              <div className="font-mono font-bold text-rose-700 dark:text-rose-300">
                FAKE RED FLAG
              </div>
              <div className="mt-0.5 text-[#334155] dark:text-slate-300">
                Uneven gap, blur, or wrong finish
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              [{activeHotspot.position.map((v) => v.toFixed(2)).join(', ')}]
            </span>
            {resolvedHotspots.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleStepHotspot(-1)}
                  aria-label="Previous hotspot"
                  className="rounded-lg border border-slate-200/80 p-1 text-[#475569] hover:border-[#84CC16] hover:text-[#84CC16] dark:border-slate-800 dark:text-[#94A3B8]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  {activeHotspotIndex + 1}/{resolvedHotspots.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleStepHotspot(1)}
                  aria-label="Next hotspot"
                  className="rounded-lg border border-slate-200/80 p-1 text-[#475569] hover:border-[#84CC16] hover:text-[#84CC16] dark:border-slate-800 dark:text-[#94A3B8]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Interactive Controls Toolbar */}
      {showControls && (
        <div
          className={[
            'absolute bottom-3.5 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-full border p-1.5 shadow-lg backdrop-blur-xl transition-colors',
            wireframe
              ? 'border-[#A3E635]/40 bg-[#0B0F14]/90'
              : 'border-slate-200/80 bg-white/95 shadow-slate-900/10 dark:border-slate-800 dark:bg-[#131A22]/95',
          ].join(' ')}
        >
          <ToolbarButton
            active={wireframe}
            wireframeStage={wireframe}
            onClick={() => setWireframe((prev) => !prev)}
            icon={<Grid className="h-3.5 w-3.5" />}
            label="CAD Wireframe"
          />
          <ToolbarButton
            active={exploded}
            wireframeStage={wireframe}
            onClick={handleToggleExploded}
            icon={<Layers className="h-3.5 w-3.5" />}
            label="Exploded View"
          />
          <ToolbarButton
            active={pinsVisible}
            wireframeStage={wireframe}
            onClick={() => setPinsVisible((prev) => !prev)}
            icon={<MapPin className="h-3.5 w-3.5" />}
            label="Hotspots"
          />
          <ToolbarButton
            active={autoRotate}
            wireframeStage={wireframe}
            onClick={() => setAutoRotate((prev) => !prev)}
            icon={autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            label={autoRotate ? 'Pause' : 'Auto-Rotate'}
          />
          <div className={`mx-0.5 hidden h-5 w-px sm:block ${wireframe ? 'bg-[#ECFCCB]0/30' : 'bg-slate-200 dark:bg-slate-700'}`} />
          <button
            type="button"
            onClick={handleResetCamera}
            className={[
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition',
              wireframe
                ? 'text-[#D9F99D] hover:bg-[#A3E635]/20'
                : 'text-[#475569] hover:bg-[#ECFCCB] hover:text-[#84CC16] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#BEF264]',
            ].join(' ')}
            title="Reset Camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      )}

      {/* Subtle Interaction Hint */}
      {!compact && !showControls && (
        <div
          className={[
            'pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] backdrop-blur-md',
            wireframe
              ? 'border-[#A3E635]/30 bg-[#0B0F14]/80 text-[#D9F99D]'
              : 'border-slate-200/80 bg-white/85 text-[#475569] dark:border-slate-800 dark:bg-[#131A22]/85 dark:text-[#94A3B8]',
          ].join(' ')}
        >
          <Compass className={`h-3 w-3 ${wireframe ? 'text-[#BEF264]' : 'text-[#84CC16]'}`} />
          <span>Drag to orbit · Scroll to zoom</span>
        </div>
      )}
    </div>
  );
}

interface ToolbarButtonProps {
  active: boolean;
  wireframeStage: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}

function ToolbarButton({ active, wireframeStage, onClick, icon, label }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all duration-200',
        active
          ? wireframeStage
            ? 'border-[#BEF264]/60 bg-[#ECFCCB]0/25 text-[#D9F99D]'
            : 'border-[#D9F99D] bg-[#ECFCCB] text-[#3F6212] dark:border-[#A3E635]/30 dark:bg-[#A3E635]/20 dark:text-[#BEF264]'
          : wireframeStage
            ? 'border-transparent text-[#ECFCCB]/80 hover:bg-white/10 hover:text-white'
            : 'border-transparent text-[#475569] hover:bg-slate-100 hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]',
      ].join(' ')}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export default Viewer3D;
