import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type { ComplianceStatus } from '../types/compliance';

export interface PulseEvent {
  id: number;
  status: ComplianceStatus;
  count: number;
  hubHint?: string;
}

interface RiskTopology3DProps {
  pulseEvent: PulseEvent | null;
  approvedCount: number;
  blockedCount: number;
  flaggedCount: number;
  frozenCount: number;
}

interface HubDef {
  id: string;
  label: string;
  sublabel: string;
  pos: THREE.Vector3;
  color: number;
}

const HUB_DEFS: HubDef[] = [
  { id: 'london', label: 'LONDON', sublabel: 'UK · FCA', pos: new THREE.Vector3(-8.2, 1.4, -3.1), color: 0xf43f5e },
  { id: 'mauritius', label: 'MAURITIUS', sublabel: 'MU · FSC', pos: new THREE.Vector3(-7.6, -1.2, 3.3), color: 0xf59e0b },
  { id: 'singapore', label: 'SINGAPORE', sublabel: 'SG · MAS', pos: new THREE.Vector3(-3.8, 2.2, -5.6), color: 0x10b981 },
  { id: 'newyork', label: 'NEW YORK', sublabel: 'US · SEC', pos: new THREE.Vector3(-3.6, -2.1, 5.4), color: 0x06b6d4 },
];

const SHIELD_POS = new THREE.Vector3(0.4, 0.2, 0);
const EXCHANGE_POS = new THREE.Vector3(8.1, 0.2, 0);

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const info = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(info);
  } catch {
    return false;
  }
}

function createLabelSprite(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAnisotropy: number,
  widthWorld = 3.1
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark pill card with crisp hairline border (no gradients)
  ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 16, canvas.width - 24, canvas.height - 32, 18);
  ctx.fill();
  ctx.stroke();

  // Indicator dot
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(46, 62, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 34px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = '#E5EDF7';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 70, 62);

  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(subtitle, 70, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(widthWorld, widthWorld * (canvas.height / canvas.width), 1);
  return sprite;
}

function buildHubNode(def: HubDef, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(def.pos);

  // Base pedestal ring
  const baseGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.24, 24);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x162032,
    metalness: 0.72,
    roughness: 0.34,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.35;
  group.add(base);

  // Glowing rim ring
  const rimGeo = new THREE.TorusGeometry(0.92, 0.045, 12, 32);
  const rimMat = new THREE.MeshStandardMaterial({
    color: def.color,
    emissive: def.color,
    emissiveIntensity: 1.4,
    metalness: 0.4,
    roughness: 0.25,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.22;
  group.add(rim);

  // Tower core stack (3 parts)
  const lowerGeo = new THREE.CylinderGeometry(0.55, 0.65, 0.48, 8);
  const lowerMat = new THREE.MeshStandardMaterial({
    color: 0x1f2b40,
    metalness: 0.65,
    roughness: 0.3,
  });
  const lower = new THREE.Mesh(lowerGeo, lowerMat);
  lower.position.y = 0.02;
  group.add(lower);

  const coreGeo = new THREE.OctahedronGeometry(0.36, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: def.color,
    emissive: def.color,
    emissiveIntensity: 0.9,
    metalness: 0.5,
    roughness: 0.2,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 0.68;
  core.name = 'hubCore';
  group.add(core);

  // Thin vertical antenna strut
  const mastGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8);
  const mast = new THREE.Mesh(mastGeo, baseMat);
  mast.position.y = 0.4;
  group.add(mast);

  // Label above hub
  const hex = `#${def.color.toString(16).padStart(6, '0')}`;
  const label = createLabelSprite(def.label, def.sublabel, hex, maxAnisotropy, 2.75);
  label.position.set(0, 1.55, 0);
  group.add(label);

  return group;
}

function buildShieldCore(maxAnisotropy: number): {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  coreMesh: THREE.Mesh;
  impactRing: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.copy(SHIELD_POS);

  // Base platform disc
  const plinthGeo = new THREE.CylinderGeometry(2.3, 2.65, 0.32, 32);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x111a2c,
    metalness: 0.78,
    roughness: 0.28,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -2.2;
  group.add(plinth);

  const plinthRingGeo = new THREE.TorusGeometry(2.32, 0.05, 12, 48);
  const cyanEmissive = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    metalness: 0.45,
    roughness: 0.2,
  });
  const plinthRing = new THREE.Mesh(plinthRingGeo, cyanEmissive);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = -2.02;
  group.add(plinthRing);

  // Outer rotating gyroscope ring
  const outerRingGeo = new THREE.TorusGeometry(2.15, 0.065, 16, 64);
  const outerRing = new THREE.Mesh(outerRingGeo, cyanEmissive);
  group.add(outerRing);

  // Inner angled gyroscope ring
  const innerRingGeo = new THREE.TorusGeometry(1.72, 0.05, 16, 48);
  const innerRingMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.15,
    metalness: 0.5,
    roughness: 0.22,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = Math.PI / 3;
  group.add(innerRing);

  // Protective physical glass shell
  const shellGeo = new THREE.IcosahedronGeometry(1.42, 1);
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.08,
    roughness: 0.14,
    transmission: 0.55,
    transparent: true,
    opacity: 0.34,
    wireframe: false,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  group.add(shell);

  // Subtle geometric lattice around glass shell
  const latticeGeo = new THREE.IcosahedronGeometry(1.46, 1);
  const latticeMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    wireframe: true,
    transparent: true,
    opacity: 0.28,
  });
  const lattice = new THREE.Mesh(latticeGeo, latticeMat);
  group.add(lattice);

  // Solid energy core
  const coreGeo = new THREE.OctahedronGeometry(0.76, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 1.6,
    metalness: 0.6,
    roughness: 0.18,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  // Impact ripple ring for blocked bounce feedback
  const impactGeo = new THREE.TorusGeometry(1.55, 0.075, 10, 40);
  const impactMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0,
  });
  const impactRing = new THREE.Mesh(impactGeo, impactMat);
  impactRing.rotation.y = Math.PI / 2;
  impactRing.position.x = -1.42;
  group.add(impactRing);

  const label = createLabelSprite(
    'SEBI SHIELD',
    'R01 · R02 · R04 · R03',
    '#22D3EE',
    maxAnisotropy,
    3.6
  );
  label.position.set(0, 3.0, 0);
  group.add(label);

  return { group, outerRing, innerRing, coreMesh, impactRing };
}

function buildExchangeNode(maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(EXCHANGE_POS);

  // Heavy foundation plinth
  const baseGeo = new THREE.BoxGeometry(2.6, 0.42, 2.6);
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x131d30,
    metalness: 0.78,
    roughness: 0.3,
  });
  const base = new THREE.Mesh(baseGeo, darkMetal);
  base.position.y = -1.35;
  group.add(base);

  // 4 corner structural columns
  const colGeo = new THREE.BoxGeometry(0.28, 2.1, 0.28);
  const colOffsets = [
    [-0.85, -0.85],
    [0.85, -0.85],
    [-0.85, 0.85],
    [0.85, 0.85],
  ];
  for (const [cx, cz] of colOffsets) {
    const col = new THREE.Mesh(colGeo, darkMetal);
    col.position.set(cx, -0.1, cz);
    group.add(col);
  }

  // Central green settlement stack
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 1.0,
    metalness: 0.52,
    roughness: 0.24,
  });
  for (let i = 0; i < 3; i += 1) {
    const plateGeo = new THREE.BoxGeometry(1.32, 0.26, 1.32);
    const plate = new THREE.Mesh(plateGeo, emeraldMat);
    plate.position.y = -0.55 + i * 0.56;
    group.add(plate);
  }

  // Cap cornice
  const capGeo = new THREE.BoxGeometry(2.45, 0.24, 2.45);
  const cap = new THREE.Mesh(capGeo, darkMetal);
  cap.position.y = 1.05;
  group.add(cap);

  // Crown beacon ring
  const beaconGeo = new THREE.TorusGeometry(0.75, 0.045, 12, 32);
  const beacon = new THREE.Mesh(beaconGeo, emeraldMat);
  beacon.rotation.x = Math.PI / 2;
  beacon.position.y = 1.24;
  group.add(beacon);

  const label = createLabelSprite(
    'NSE / BSE',
    'SETTLEMENT VENUE',
    '#10B981',
    maxAnisotropy,
    3.15
  );
  label.position.set(0, 2.25, 0);
  group.add(label);

  return group;
}

interface PulseParticle {
  mesh: THREE.Mesh;
  status: ComplianceStatus;
  hubIndex: number;
  progress: number;
  speed: number;
  bouncing: boolean;
  bounceVelocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function RiskTopology3D({
  pulseEvent,
  approvedCount,
  blockedCount,
  flaggedCount,
  frozenCount,
}: RiskTopology3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [isSoftwareRenderer, setIsSoftwareRenderer] = useState(false);
  const pausedRef = useRef(paused);
  const spawnBurstRef = useRef<((status: ComplianceStatus, count: number, hubHint?: string) => void) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // React to live orders/batches with matching pulse bursts
  useEffect(() => {
    if (!pulseEvent || !spawnBurstRef.current) return;
    spawnBurstRef.current(pulseEvent.status, Math.min(pulseEvent.count, 10), pulseEvent.hubHint);
  }, [pulseEvent]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const isSoftwareGl = detectSoftwareGl(renderer);
    setIsSoftwareRenderer(isSoftwareGl);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x090d16, 1);

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const defaultCamPos = new THREE.Vector3(0.4, 7.6, 17.5);
    const defaultTarget = new THREE.Vector3(0.2, 0.1, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.update();

    resetViewRef.current = () => {
      camera.position.copy(defaultCamPos);
      controls.target.copy(defaultTarget);
      controls.update();
    };

    // Lighting rig: cool hemi + warm key + cyan rim
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
    keyLight.position.set(10, 14, 12);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.15);
    rimLight.position.set(-12, 6, -10);
    scene.add(rimLight);

    // Subtle ground grid plane
    const grid = new THREE.GridHelper(34, 24, 0x1e3a5f, 0x111c2f);
    grid.position.y = -2.42;
    scene.add(grid);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Build hubs, central SEBI shield, and NSE/BSE exchange
    const hubGroups = HUB_DEFS.map((def) => {
      const g = buildHubNode(def, maxAnisotropy);
      scene.add(g);
      return g;
    });

    const shield = buildShieldCore(maxAnisotropy);
    scene.add(shield.group);

    const exchangeGroup = buildExchangeNode(maxAnisotropy);
    scene.add(exchangeGroup);

    // Build curved conduits from each Hub -> Shield
    const hubCurves = HUB_DEFS.map((def) => {
      const mid = def.pos.clone().lerp(SHIELD_POS, 0.5);
      mid.y += 1.35;
      const curve = new THREE.QuadraticBezierCurve3(
        def.pos.clone().add(new THREE.Vector3(0.45, 0.35, 0)),
        mid,
        SHIELD_POS.clone().add(new THREE.Vector3(-1.45, 0.05, 0))
      );
      const pts = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x25405f,
        transparent: true,
        opacity: 0.72,
      });
      scene.add(new THREE.Line(lineGeo, lineMat));
      return curve;
    });

    // Conduit from Shield -> NSE/BSE Exchange
    const outCurve = new THREE.QuadraticBezierCurve3(
      SHIELD_POS.clone().add(new THREE.Vector3(1.5, 0.05, 0)),
      new THREE.Vector3(4.2, 1.3, 0),
      EXCHANGE_POS.clone().add(new THREE.Vector3(-1.25, 0.1, 0))
    );
    const outLineGeo = new THREE.BufferGeometry().setFromPoints(outCurve.getPoints(32));
    const outLineMat = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.8,
    });
    scene.add(new THREE.Line(outLineGeo, outLineMat));

    // Shared pulse geometries & materials
    const pulseGeo = new THREE.SphereGeometry(0.16, 12, 12);
    const pulseMaterials: Record<ComplianceStatus, THREE.MeshBasicMaterial> = {
      APPROVED: new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      REJECTED: new THREE.MeshBasicMaterial({ color: 0xfb7185 }),
      FLAGGED: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    };

    const pulses: PulseParticle[] = [];
    const maxPulses = isSoftwareGl ? 18 : 34;
    let impactFlash = 0;

    function pickHubIndex(status: ComplianceStatus, hint?: string): number {
      if (hint) {
        const lower = hint.toLowerCase();
        if (lower.includes('uk') || lower.includes('thames') || lower.includes('london')) return 0;
        if (lower.includes('mauritius') || lower.includes('orion')) return 1;
        if (lower.includes('singapore') || lower.includes('apex')) return 2;
        if (lower.includes('nordic') || lower.includes('kansai') || lower.includes('new')) return 3;
      }
      if (status === 'REJECTED') return Math.random() < 0.55 ? 1 : 0;
      if (status === 'FLAGGED') return 3;
      return 2;
    }

    function spawnPulse(status: ComplianceStatus, hubIndex?: number) {
      if (pulses.length >= maxPulses) return;
      const idx = hubIndex ?? pickHubIndex(status);
      const mesh = new THREE.Mesh(pulseGeo, pulseMaterials[status]);
      mesh.position.copy(HUB_DEFS[idx].pos);
      scene.add(mesh);
      pulses.push({
        mesh,
        status,
        hubIndex: idx,
        progress: 0,
        speed: status === 'REJECTED' ? 0.58 + Math.random() * 0.2 : 0.45 + Math.random() * 0.16,
        bouncing: false,
        bounceVelocity: new THREE.Vector3(),
        life: 0,
        maxLife: 1.15,
      });
    }

    spawnBurstRef.current = (status: ComplianceStatus, count: number, hubHint?: string) => {
      const idx = pickHubIndex(status, hubHint);
      for (let i = 0; i < count; i += 1) {
        spawnPulse(status, idx);
        const p = pulses[pulses.length - 1];
        if (p) p.progress = -i * 0.12;
      }
    };

    // Seed initial ambient flow
    spawnPulse('APPROVED', 2);
    spawnPulse('REJECTED', 0);
    spawnPulse('FLAGGED', 3);

    // Pre-allocated math helpers outside the tick loop
    const tmpPos = new THREE.Vector3();
    const clock = new THREE.Clock();
    let ambientTimer = 0;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          gl.flush();
        }
        timerId = setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, 80);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.06);

      if (!pausedRef.current) {
        // Animate shield gyroscopes
        shield.outerRing.rotation.y += dt * 0.52;
        shield.outerRing.rotation.x += dt * 0.24;
        shield.innerRing.rotation.z -= dt * 0.7;
        shield.innerRing.rotation.y += dt * 0.3;
        shield.coreMesh.rotation.y += dt * 0.9;
        shield.coreMesh.rotation.x += dt * 0.45;

        // Subtle bob on hub octahedrons
        const elapsed = clock.elapsedTime;
        for (let i = 0; i < hubGroups.length; i += 1) {
          const core = hubGroups[i].getObjectByName('hubCore');
          if (core) {
            core.rotation.y += dt * (0.9 + i * 0.15);
            core.position.y = 0.68 + Math.sin(elapsed * 2 + i * 1.4) * 0.08;
          }
        }

        // Ambient trade pulses
        ambientTimer += dt;
        if (ambientTimer > (isSoftwareGl ? 1.1 : 0.72)) {
          ambientTimer = 0;
          const r = Math.random();
          if (r < 0.52) spawnPulse('APPROVED');
          else if (r < 0.84) spawnPulse('REJECTED');
          else spawnPulse('FLAGGED');
        }

        // Update pulses along curved routes
        for (let i = pulses.length - 1; i >= 0; i -= 1) {
          const p = pulses[i];

          if (p.bouncing) {
            p.life += dt;
            p.bounceVelocity.y -= dt * 4.4;
            p.mesh.position.addScaledVector(p.bounceVelocity, dt);
            const scale = Math.max(0.05, 1 - p.life / p.maxLife);
            p.mesh.scale.setScalar(scale);
            if (p.life >= p.maxLife) {
              scene.remove(p.mesh);
              pulses.splice(i, 1);
            }
            continue;
          }

          p.progress += dt * p.speed;
          if (p.progress < 0) {
            p.mesh.visible = false;
            continue;
          }
          p.mesh.visible = true;

          if (p.progress <= 1) {
            hubCurves[p.hubIndex].getPoint(p.progress, tmpPos);
            p.mesh.position.copy(tmpPos);
          } else if (p.status === 'REJECTED') {
            // Bounce crimson pulses off the SEBI Shield core
            p.bouncing = true;
            p.bounceVelocity.set(
              -2.8 - Math.random() * 1.6,
              1.6 + Math.random() * 1.8,
              (Math.random() - 0.5) * 3.4
            );
            impactFlash = 0.95;
          } else if (p.status === 'FLAGGED') {
            // Amber pulses pause/orbit briefly then dissolve for manual review
            const holdT = p.progress - 1;
            if (holdT < 0.85) {
              const angle = holdT * 3.2;
              p.mesh.position.set(
                SHIELD_POS.x + Math.cos(angle) * 1.85,
                SHIELD_POS.y + Math.sin(angle * 0.7) * 0.9,
                Math.sin(angle) * 1.85
              );
            } else {
              scene.remove(p.mesh);
              pulses.splice(i, 1);
            }
          } else {
            // Approved green pulses continue smoothly into NSE/BSE Exchange
            const outT = (p.progress - 1) * 1.25;
            if (outT >= 1) {
              scene.remove(p.mesh);
              pulses.splice(i, 1);
            } else {
              outCurve.getPoint(outT, tmpPos);
              p.mesh.position.copy(tmpPos);
            }
          }
        }

        // Decay impact ring on shield face
        if (impactFlash > 0.01) {
          impactFlash = Math.max(0, impactFlash - dt * 2.2);
          const mat = shield.impactRing.material as THREE.MeshBasicMaterial;
          mat.opacity = impactFlash;
          shield.impactRing.scale.setScalar(1 + (1 - impactFlash) * 0.55);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      scheduleNext();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (mat) {
          if (Array.isArray(mat)) {
            mat.forEach((m) => {
              if ('map' in m && m.map) (m.map as THREE.Texture).dispose();
              m.dispose();
            });
          } else {
            if ('map' in mat && mat.map) (mat.map as THREE.Texture).dispose();
            mat.dispose();
          }
        }
      });

      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      spawnBurstRef.current = null;
      resetViewRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-[370px] w-full overflow-hidden rounded-xl border border-[#1E293B] bg-[#090D16] sm:h-[410px]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-left title overlay (solid dark, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 max-w-[260px] rounded-lg border border-[#1E293B] bg-[#0B1220]/95 px-3 py-2">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[#22D3EE] uppercase">
          3D Risk Topology
        </p>
        <p className="mt-0.5 text-xs font-medium text-[#E5EDF7]">
          Global FPI Order Flow → SEBI Shield
        </p>
      </div>

      {/* Top-right compact legend */}
      <div className="pointer-events-none absolute top-3.5 right-3.5 hidden items-center gap-3 rounded-lg border border-[#1E293B] bg-[#0B1220]/95 px-3 py-1.5 text-[11px] text-[#CBD5E1] sm:flex">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Pass ({approvedCount})
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full bg-rose-400" />
          Bounce ({blockedCount})
        </span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Hold ({flaggedCount})
        </span>
        <span className="hidden items-center gap-1.5 border-l border-[#1E293B] pl-3 whitespace-nowrap text-[#94A3B8] lg:inline-flex">
          {frozenCount} Frozen
        </span>
      </div>

      {/* Bottom control bar */}
      <div className="absolute right-3.5 bottom-3.5 left-3.5 flex flex-wrap items-center justify-between gap-2">
        <p className="hidden rounded-md border border-[#1E293B] bg-[#0B1220]/92 px-2.5 py-1 text-[11px] text-[#94A3B8] md:block">
          Drag to orbit · Scroll to zoom{isSoftwareRenderer ? ' · Compatibility render' : ''}
        </p>
        <div className="flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0B1220]/95 p-1">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[#CBD5E1] transition hover:bg-[#172033] hover:text-white"
          >
            {paused ? <Play className="h-3.5 w-3.5 text-[#22D3EE]" /> : <Pause className="h-3.5 w-3.5 text-[#22D3EE]" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            onClick={() => {
              spawnBurstRef.current?.('APPROVED', 4);
              spawnBurstRef.current?.('REJECTED', 4);
              spawnBurstRef.current?.('FLAGGED', 2);
            }}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[#CBD5E1] transition hover:bg-[#172033] hover:text-white"
          >
            <Zap className="h-3.5 w-3.5 text-emerald-400" />
            Burst
          </button>
          <button
            type="button"
            onClick={() => resetViewRef.current?.()}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap text-[#CBD5E1] transition hover:bg-[#172033] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
