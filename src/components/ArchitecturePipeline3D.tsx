import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  CheckCircle2,
  Power,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { RuleId, RuleMetric } from '../types/compliance';

export type PipelineNodeId = 'REQUEST' | RuleId | 'EXCHANGE';

interface PipelineNodeDef {
  id: PipelineNodeId;
  shortLabel: string;
  title: string;
  x: number;
  accent: number;
  subtitle: string;
}

const PIPELINE_NODES: PipelineNodeDef[] = [
  { id: 'REQUEST', shortLabel: 'REQ', title: 'Order Gateway', x: -10.5, accent: 0x38bdf8, subtitle: 'POST /api/validate-order' },
  { id: 'R01', shortLabel: 'R01', title: 'License Gate', x: -6.3, accent: 0x06b6d4, subtitle: 'Regulator & Expiry' },
  { id: 'R02', shortLabel: 'R02', title: 'Merger Lock', x: -2.1, accent: 0xf43f5e, subtitle: 'Type I Freeze' },
  { id: 'R04', shortLabel: 'R04', title: 'Group Cap', x: 2.1, accent: 0xa855f7, subtitle: '₹50 Cr Exposure' },
  { id: 'R03', shortLabel: 'R03', title: 'Closing Guard', x: 6.3, accent: 0xf59e0b, subtitle: '15:15–15:30 IST' },
  { id: 'EXCHANGE', shortLabel: 'NSE', title: 'Exchange Route', x: 10.5, accent: 0x10b981, subtitle: 'NSE / BSE OMS' },
];

interface ArchitecturePipeline3DProps {
  rules: RuleMetric[];
  avgLatencyMs: number;
  totalOrders: number;
  approvedOrders: number;
  togglingRule: RuleId | null;
  onToggleRule: (ruleId: RuleId, enabled: boolean) => void;
}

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

function makeNodeLabel(
  code: string,
  title: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 136;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 12, canvas.width - 20, canvas.height - 24, 16);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillStyle = accentHex;
  ctx.textAlign = 'center';
  ctx.fillText(code, canvas.width / 2, 54);

  ctx.font = '700 30px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = '#E5EDF7';
  ctx.fillText(title, canvas.width / 2, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(2.9, 0.9, 1);
  return sprite;
}

export function ArchitecturePipeline3D({
  rules,
  avgLatencyMs,
  totalOrders,
  approvedOrders,
  togglingRule,
  onToggleRule,
}: ArchitecturePipeline3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<PipelineNodeId>('R02');
  const [hoveredId, setHoveredId] = useState<PipelineNodeId | null>(null);
  const [isSoftwareRenderer, setIsSoftwareRenderer] = useState(false);

  const selectedIdRef = useRef<PipelineNodeId>(selectedId);
  const ruleEnabledRef = useRef<Record<RuleId, boolean>>({ R01: true, R02: true, R04: true, R03: true });
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    const map: Record<RuleId, boolean> = { R01: true, R02: true, R04: true, R03: true };
    for (const r of rules) {
      map[r.rule_id] = r.enabled;
    }
    ruleEnabledRef.current = map;
  }, [rules]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 280);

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
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x090d16, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d16);
    scene.fog = new THREE.FogExp2(0x090d16, 0.015);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const frustumSize = 11.2;
    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      -50,
      100
    );
    const defaultCamPos = new THREE.Vector3(0, 11, 16);
    camera.position.copy(defaultCamPos);
    camera.lookAt(0, 0, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = true;
    controls.minZoom = 0.65;
    controls.maxZoom = 1.9;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();

    resetViewRef.current = () => {
      camera.position.copy(defaultCamPos);
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      controls.target.set(0, 0, 0);
      controls.update();
    };

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.8));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.8);
    keyLight.position.set(12, 18, 12);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.0);
    rimLight.position.set(-14, 8, -10);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(34, 24, 0x1c3554, 0x101a2c);
    grid.position.y = -1.75;
    scene.add(grid);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const pickTargets: THREE.Object3D[] = [];
    const nodeRefs = new Map<
      PipelineNodeId,
      {
        accentMat: THREE.MeshStandardMaterial;
        haloRing: THREE.Mesh;
        capMesh: THREE.Mesh;
        baseColor: number;
      }
    >();

    // Build 6 composite isometric gate modules
    for (const def of PIPELINE_NODES) {
      const group = new THREE.Group();
      group.position.set(def.x, 0, 0);
      group.userData.nodeId = def.id;

      // Pedestal slab
      const slabGeo = new THREE.BoxGeometry(2.6, 0.32, 2.8);
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0x121b2d,
        metalness: 0.78,
        roughness: 0.32,
      });
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.y = -1.25;
      slab.userData.nodeId = def.id;
      group.add(slab);

      // Server/gate main housing (composite pillars + crossbar)
      const pillarGeo = new THREE.BoxGeometry(0.45, 2.1, 2.0);
      const housingMat = new THREE.MeshStandardMaterial({
        color: 0x1b273c,
        metalness: 0.68,
        roughness: 0.3,
      });
      const backPillar = new THREE.Mesh(pillarGeo, housingMat);
      backPillar.position.set(0, -0.05, -0.75);
      backPillar.rotation.y = Math.PI / 2;
      backPillar.userData.nodeId = def.id;
      group.add(backPillar);

      const frontPillar = new THREE.Mesh(pillarGeo, housingMat);
      frontPillar.position.set(0, -0.05, 0.75);
      frontPillar.rotation.y = Math.PI / 2;
      frontPillar.userData.nodeId = def.id;
      group.add(frontPillar);

      const topArchGeo = new THREE.BoxGeometry(2.1, 0.42, 2.05);
      const capMesh = new THREE.Mesh(topArchGeo, housingMat);
      capMesh.position.set(0, 1.05, 0);
      capMesh.userData.nodeId = def.id;
      group.add(capMesh);

      // Glowing accent gate core bar
      const accentGeo = new THREE.BoxGeometry(0.32, 1.65, 1.02);
      const accentMat = new THREE.MeshStandardMaterial({
        color: def.accent,
        emissive: def.accent,
        emissiveIntensity: 1.15,
        metalness: 0.45,
        roughness: 0.22,
      });
      const coreBar = new THREE.Mesh(accentGeo, accentMat);
      coreBar.position.set(0, 0.02, 0);
      coreBar.userData.nodeId = def.id;
      group.add(coreBar);

      // Selection halo ring on floor
      const haloGeo = new THREE.RingGeometry(1.55, 1.75, 36);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const haloRing = new THREE.Mesh(haloGeo, haloMat);
      haloRing.rotation.x = -Math.PI / 2;
      haloRing.position.y = -1.07;
      group.add(haloRing);

      // Floating crisp label
      const hex = `#${def.accent.toString(16).padStart(6, '0')}`;
      const label = makeNodeLabel(def.shortLabel, def.title, hex, maxAnisotropy);
      label.position.set(0, 2.15, 0);
      group.add(label);

      scene.add(group);
      pickTargets.push(slab, backPillar, frontPillar, capMesh, coreBar);
      nodeRefs.set(def.id, { accentMat, haloRing, capMesh, baseColor: def.accent });
    }

    // Conduit rails between nodes
    const railGeo = new THREE.CylinderGeometry(0.08, 0.08, 21.0, 12);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x274060,
      metalness: 0.72,
      roughness: 0.3,
    });
    const rail1 = new THREE.Mesh(railGeo, railMat);
    rail1.rotation.z = Math.PI / 2;
    rail1.position.set(0, -0.45, -0.25);
    scene.add(rail1);

    const rail2 = new THREE.Mesh(railGeo, railMat);
    rail2.rotation.z = Math.PI / 2;
    rail2.position.set(0, -0.45, 0.25);
    scene.add(rail2);

    // Animated packets traversing pipeline
    const packetGeo = new THREE.BoxGeometry(0.32, 0.24, 0.32);
    const packetMatGreen = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const packetMatCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const packetCount = isSoftwareGl ? 6 : 10;
    const packets = Array.from({ length: packetCount }, (_, idx) => {
      const m = new THREE.Mesh(packetGeo, idx % 2 === 0 ? packetMatGreen : packetMatCyan);
      m.position.set(-11 + idx * 2.2, 0.05, idx % 2 === 0 ? -0.25 : 0.25);
      scene.add(m);
      return { mesh: m, t: idx / packetCount };
    });

    // Raycasting for hover & click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let activeHover: PipelineNodeId | null = null;

    const getHitNode = (event: PointerEvent): PipelineNodeId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.nodeId as PipelineNodeId) ?? null;
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const hit = getHitNode(e);
      if (hit) setSelectedId(hit);
    };
    const onPointerMove = (e: PointerEvent) => {
      const hit = getHitNode(e);
      if (hit !== activeHover) {
        activeHover = hit;
        setHoveredId(hit);
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 240);
      const a = w / h;
      camera.left = (-frustumSize * a) / 2;
      camera.right = (frustumSize * a) / 2;
      camera.top = frustumSize / 2;
      camera.bottom = -frustumSize / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') gl.flush();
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
      const elapsed = clock.elapsedTime;

      // Update node glow according to live rule enabled state & selection
      nodeRefs.forEach((ref, id) => {
        const isRule = id === 'R01' || id === 'R02' || id === 'R03' || id === 'R04';
        const enabled = isRule ? ruleEnabledRef.current[id] : true;
        const selected = id === selectedIdRef.current;
        const hovered = id === activeHover;

        if (!enabled) {
          ref.accentMat.color.setHex(0x475569);
          ref.accentMat.emissive.setHex(0x1e293b);
          ref.accentMat.emissiveIntensity = 0.2;
        } else {
          ref.accentMat.color.setHex(ref.baseColor);
          ref.accentMat.emissive.setHex(ref.baseColor);
          ref.accentMat.emissiveIntensity = selected
            ? 1.75 + Math.sin(elapsed * 4) * 0.25
            : hovered
            ? 1.45
            : 0.95;
        }

        const haloMat = ref.haloRing.material as THREE.MeshBasicMaterial;
        haloMat.opacity = selected ? 0.92 : hovered ? 0.45 : 0;
        if (selected) {
          haloMat.color.setHex(enabled ? ref.baseColor : 0x64748b);
        }
        ref.capMesh.position.y = selected ? 1.15 + Math.sin(elapsed * 3) * 0.05 : 1.05;
      });

      // Move packets along rails
      for (const p of packets) {
        p.t = (p.t + dt * 0.14) % 1;
        p.mesh.position.x = -10.8 + p.t * 21.6;
        p.mesh.rotation.y += dt * 1.8;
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
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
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
      resetViewRef.current = null;
    };
  }, []);

  const selectedDef = PIPELINE_NODES.find((n) => n.id === selectedId) ?? PIPELINE_NODES[1];
  const selectedRule =
    selectedId === 'REQUEST' || selectedId === 'EXCHANGE'
      ? null
      : rules.find((r) => r.rule_id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      {/* 3D Isometric Pipeline Canvas */}
      <div className="relative h-[360px] w-full overflow-hidden rounded-xl border border-[#1E293B] bg-[#090D16] sm:h-[400px]">
        <div ref={mountRef} className="h-full w-full" />

        <div className="pointer-events-none absolute top-3.5 left-3.5 rounded-lg border border-[#1E293B] bg-[#0B1220]/95 px-3 py-2">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#22D3EE] uppercase">
            Interactive 3D Pipeline
          </p>
          <p className="mt-0.5 text-xs text-[#CBD5E1]">
            Click any gate node to inspect latency & toggle live rules
          </p>
        </div>

        <div className="absolute right-3.5 bottom-3.5 flex items-center gap-2">
          {hoveredId && (
            <span className="rounded-md border border-[#22D3EE]/40 bg-[#0B1220]/95 px-2.5 py-1 font-mono text-[11px] text-[#22D3EE]">
              {hoveredId}
            </span>
          )}
          <button
            type="button"
            onClick={() => resetViewRef.current?.()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0B1220]/95 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#2E3D56] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset View
          </button>
        </div>
        {isSoftwareRenderer && (
          <div className="pointer-events-none absolute bottom-3.5 left-3.5 rounded-md border border-[#1E293B] bg-[#0B1220]/92 px-2 py-1 text-[10px] text-[#94A3B8]">
            Compatibility mode
          </div>
        )}
      </div>

      {/* Quick Node Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {PIPELINE_NODES.map((node) => {
          const rule = rules.find((r) => r.rule_id === node.id);
          const isSelected = selectedId === node.id;
          const bypassed = rule ? !rule.enabled : false;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setSelectedId(node.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                isSelected
                  ? 'border-[#22D3EE] bg-[#0E2438] text-white'
                  : bypassed
                  ? 'border-[#334155] bg-[#0F172A] text-[#64748B] hover:text-[#CBD5E1]'
                  : 'border-[#1E293B] bg-[#111827] text-[#CBD5E1] hover:border-[#2E3D56] hover:text-white'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  bypassed ? 'bg-slate-600' : 'bg-[#22D3EE]'
                }`}
              />
              <span className="font-mono">{node.shortLabel}</span>
              <span className="hidden sm:inline">{node.title}</span>
              {bypassed && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-400">
                  BYPASSED
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Node Inspector Dock */}
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#0E2438] px-2 py-0.5 font-mono text-xs font-semibold text-[#22D3EE]">
                {selectedDef.shortLabel}
              </span>
              <h3 className="font-display text-lg font-semibold text-white">
                {selectedDef.title}
              </h3>
              {selectedRule && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                    selectedRule.enabled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {selectedRule.enabled ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" /> ACTIVE
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" /> BYPASSED
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="max-w-2xl text-sm text-[#94A3B8]">
              {selectedRule
                ? selectedRule.description
                : selectedId === 'REQUEST'
                ? 'Express validation gateway sanitizing payloads (entity_id, ticker, side, quantity, price, HH:MM IST) before invoking the synchronous rule pipeline.'
                : 'Final exchange routing venue accepting APPROVED orders into NSE/BSE execution queues and retaining FLAGGED trades for manual desk review.'}
            </p>
            {selectedRule && (
              <p className="font-mono text-xs text-[#64748B]">
                Ref: {selectedRule.sebi_reference}
              </p>
            )}
          </div>

          {selectedRule && (
            <button
              type="button"
              disabled={togglingRule === selectedRule.rule_id}
              onClick={() => onToggleRule(selectedRule.rule_id, !selectedRule.enabled)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold whitespace-nowrap transition disabled:opacity-60 ${
                selectedRule.enabled
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {togglingRule === selectedRule.rule_id
                ? 'Updating...'
                : selectedRule.enabled
                ? 'Bypass Rule Live'
                : 'Re-Enable Rule'}
            </button>
          )}
        </div>

        {/* Metrics Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {selectedRule ? (
            <>
              <MetricBox
                label="Avg Latency"
                value={`${(selectedRule.avg_latency_ms * 1000).toFixed(1)} µs`}
                sub={`${selectedRule.avg_latency_ms.toFixed(4)} ms`}
              />
              <MetricBox
                label="Evaluated"
                value={String(selectedRule.evaluated)}
                sub={`${selectedRule.skipped} skipped`}
              />
              <MetricBox
                label="Triggered"
                value={String(selectedRule.triggered)}
                sub={selectedRule.action_type === 'HARD_REJECT' ? 'Hard Reject' : 'Manual Flag'}
              />
              <MetricBox
                label="Catch Rate"
                value={`${selectedRule.trigger_rate_pct.toFixed(1)}%`}
                sub={selectedRule.category}
              />
            </>
          ) : (
            <>
              <MetricBox
                label="Total Orders"
                value={String(totalOrders)}
                sub={selectedId === 'REQUEST' ? 'Ingested' : 'Processed'}
              />
              <MetricBox
                label="Avg Pipeline Latency"
                value={`${avgLatencyMs.toFixed(3)} ms`}
                sub="End-to-end"
              />
              <MetricBox
                label="Approved Routed"
                value={String(approvedOrders)}
                sub="Sent to OMS"
              />
              <MetricBox
                label="Active Status"
                value="ONLINE"
                sub={selectedDef.subtitle}
                icon
              />
            </>
          )}
        </div>
      </div>

      {/* Live Rule Toggle Matrix */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {rules.map((rule) => (
          <div
            key={rule.rule_id}
            onClick={() => setSelectedId(rule.rule_id)}
            className={`cursor-pointer rounded-xl border p-4 transition ${
              selectedId === rule.rule_id
                ? 'border-[#22D3EE]/70 bg-[#131E32]'
                : 'border-[#1E293B] bg-[#111827] hover:border-[#2E3D56]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#22D3EE]">
                    {rule.rule_id}
                  </span>
                  <span className="truncate text-sm font-semibold text-white">
                    {rule.rule_name}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#94A3B8]">{rule.sebi_reference}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled}
                disabled={togglingRule === rule.rule_id}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleRule(rule.rule_id, !rule.enabled);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                  rule.enabled
                    ? 'border-emerald-400/50 bg-emerald-500/80'
                    : 'border-slate-600 bg-slate-800'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    rule.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[#94A3B8] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Activity className="h-3 w-3 text-[#22D3EE]" />
                {rule.avg_latency_ms.toFixed(4)} ms
              </span>
              <span>{rule.evaluated} eval</span>
              <span>{rule.triggered} hits</span>
              <span className={rule.enabled ? 'text-emerald-400' : 'text-amber-400'}>
                {rule.enabled ? 'ENFORCED' : 'BYPASSED'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricBox({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon?: boolean;
}) {
  return (
    <div className="rounded-lg border border-[#1E293B] bg-[#0B1220] px-3 py-2.5">
      <p className="text-[11px] font-medium text-[#94A3B8]">{label}</p>
      <p className="mt-1 flex items-center gap-1.5 font-mono text-base font-semibold text-white tabular-nums">
        {icon && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-[#64748B]">{sub}</p>
    </div>
  );
}
