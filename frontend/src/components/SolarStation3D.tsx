"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw, Plane } from "lucide-react";
import type { PanelState } from "@/types/solar";

const COLORS: Record<PanelState["status"], number> = {
  normal: 0x10b981,
  dust: 0xf59e0b,
  hotspot: 0xef4444,
};

const ZONE_BG: Record<string, string> = {
  A: "rgba(56,189,248,0.10)",
  B: "rgba(16,185,129,0.10)",
  C: "rgba(245,158,11,0.10)",
  D: "rgba(239,68,68,0.10)",
};

interface Props {
  panels: PanelState[];
  patrol: boolean;
  onTogglePatrol: () => void;
  onResetCamera: () => void;
  affectedIds?: string[];
}

export function SolarStation3D({ panels, patrol, onTogglePatrol, onResetCamera, affectedIds = [] }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const panelMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const droneRef = useRef<THREE.Group | null>(null);
  const cartRef = useRef<THREE.Group | null>(null);
  const selectRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const pointerRef = useRef(new THREE.Vector2());
  const patrolRef = useRef(patrol);
  patrolRef.current = patrol;

  const [selected, setSelected] = useState<PanelState | null>(null);

  // init scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.Fog(0x070b14, 30, 80);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(18, 16, 22);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1, 0);
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.minDistance = 6;
    controls.maxDistance = 60;
    controlsRef.current = controls;

    // lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const sun = new THREE.DirectionalLight(0xfff2cc, 1.2);
    sun.position.set(15, 25, 10);
    scene.add(sun);

    // ground grid
    const grid = new THREE.GridHelper(40, 40, 0x1e3a5f, 0x0f1f3a);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    scene.add(grid);

    // zone slabs (A B C D)
    const slabGeo = new THREE.BoxGeometry(7, 0.05, 5);
    const zonePos: Record<string, [number, number]> = {
      A: [-8.5, -5.5],
      B: [0.5, -5.5],
      C: [-8.5, 5.5],
      D: [0.5, 5.5],
    };
    (["A", "B", "C", "D"] as const).forEach((z) => {
      const [x, y] = zonePos[z];
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(ZONE_BG[z].replace(/[\d.]+\)$/, "0.6)")),
        transparent: true,
      });
      const slab = new THREE.Mesh(slabGeo, mat);
      slab.position.set(x, -0.03, y);
      scene.add(slab);
    });

    // panels
    const panelGeo = new THREE.BoxGeometry(0.95, 0.08, 1.5);
    const createPanel = (row: number, col: number) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.4,
        roughness: 0.35,
        emissive: 0x000000,
      });
      const mesh = new THREE.Mesh(panelGeo, mat);
      // spacing
      const gap = 0.25;
      mesh.position.set(
        (col - 3.5) * (0.95 + gap),
        0.85,
        (row - 2.5) * (1.5 + gap),
      );
      mesh.rotation.x = -Math.PI / 7.5;
      mesh.userData.row = row;
      mesh.userData.col = col;
      scene.add(mesh);
      // frame bracket
      const bracket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 }),
      );
      bracket.position.set(mesh.position.x, 0.4, mesh.position.z);
      scene.add(bracket);
      return mesh;
    };

    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 8; c++) {
        const mesh = createPanel(r, c);
        panelMeshesRef.current.set(`${r}-${c}`, mesh);
      }
    }

    // virtual drone (group)
    const drone = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1e40af, metalness: 0.6 }),
    );
    drone.add(body);
    // scan cone
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 2.2, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
      }),
    );
    cone.rotation.x = Math.PI;
    cone.position.y = -1.3;
    drone.add(cone);
    drone.position.set(0, 8, 0);
    scene.add(drone);
    droneRef.current = drone;

    // ground cart
    const cart = new THREE.Group();
    const cartBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.4, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5 }),
    );
    cartBody.position.y = 0.3;
    cart.add(cartBody);
    cart.position.set(-10, 0, -8);
    scene.add(cart);
    cartRef.current = cart;

    // selection ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.85, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);
    selectRef.current = ring;

    // click handler
    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerRef.current.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerRef.current.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(pointerRef.current, camera);
      const meshes = Array.from(panelMeshesRef.current.values());
      const hits = raycasterRef.current.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const m = hits[0].object;
        const row = m.userData.row as number;
        const col = m.userData.col as number;
        // look up panel in parent via callback closure
        window.dispatchEvent(
          new CustomEvent("solar:panel-click", { detail: { row, col } }),
        );
      }
    };
    renderer.domElement.addEventListener("click", onClick);

    // animation loop
    const clock = new THREE.Clock();
    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      controls.update();

      // hotspot pulse
      panelMeshesRef.current.forEach((mesh) => {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat.emissiveIntensity && mat.emissiveIntensity > 0) {
          mat.emissiveIntensity = 0.4 + 0.4 * Math.abs(Math.sin(t * 3));
        }
      });

      // patrol
      if (patrolRef.current) {
        if (droneRef.current) {
          // snake pattern
          const speed = 0.25;
          const u = (t * speed) % 2; // 0..2
          const colIdx = (Math.floor(u) % 8 + 8) % 8;
          const rowFloat = (u - Math.floor(u)) * 6;
          droneRef.current.position.x = (colIdx - 3.5) * 1.2;
          droneRef.current.position.z = (rowFloat - 2.5) * 1.7;
          droneRef.current.position.y = 6 + Math.sin(t * 1.5) * 0.5;
        }
        if (cartRef.current) {
          cartRef.current.position.x = Math.sin(t * 0.3) * 9;
          cartRef.current.position.z = -9 + Math.cos(t * 0.3) * 0.5;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    // resize
    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("click", onClick);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // sync panels state -> mesh color
  useEffect(() => {
    const affected = new Set(affectedIds);
    panels.forEach((p) => {
      const mesh = panelMeshesRef.current.get(`${p.row}-${p.col}`);
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(COLORS[p.status]);
      if (p.status === "hotspot") {
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = 0.5;
      } else if (affected.has(p.id)) {
        mat.emissive.setHex(0xf59e0b);
        mat.emissiveIntensity = 0.35;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    });
  }, [panels, affectedIds]);

  // listen click from scene
  useEffect(() => {
    const handler = (e: Event) => {
      const { row, col } = (e as CustomEvent<{ row: number; col: number }>).detail;
      const found = panels.find((p) => p.row === row && p.col === col) ?? null;
      setSelected(found);
      const mesh = panelMeshesRef.current.get(`${row}-${col}`);
      const ring = selectRef.current;
      if (mesh && ring) {
        ring.visible = true;
        ring.position.set(mesh.position.x, 0.05, mesh.position.z);
      }
    };
    window.addEventListener("solar:panel-click", handler);
    return () => window.removeEventListener("solar:panel-click", handler);
  }, [panels]);

  return (
    <div className="glow-card relative h-[420px] overflow-hidden">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="absolute left-3 top-3 flex gap-2">
        <button
          onClick={onResetCamera}
          className="flex items-center gap-1 rounded-md border border-border-glow bg-bg-card px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-accent-ai"
        >
          <RotateCcw className="h-3 w-3" />
          重置视角
        </button>
        <button
          onClick={onTogglePatrol}
          className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] ${
            patrol
              ? "border-accent-ai bg-accent-ai/15 text-accent-ai"
              : "border-border-glow bg-bg-card text-slate-300"
          }`}
        >
          <Plane className="h-3 w-3" />
          {patrol ? "停止巡检" : "启动巡检动画"}
        </button>
      </div>

      {/* telemetry card */}
      {selected && (
        <div className="absolute right-3 top-3 w-[240px] rounded-md border border-accent-ai/40 bg-bg-card/95 p-3 text-xs backdrop-blur">
          <div className="mb-1 flex items-center justify-between">
            <div className="font-mono text-sm text-accent-ai">
              {selected.id}
            </div>
            <button
              onClick={() => {
                setSelected(null);
                if (selectRef.current) selectRef.current.visible = false;
              }}
              className="text-slate-500 hover:text-slate-200"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-y-1 text-slate-300">
            <div>分区</div><div className="text-right">{selected.zone}</div>
            <div>温度</div><div className="text-right">{selected.temperature_c.toFixed(1)} °C</div>
            <div>积灰率</div><div className="text-right">{selected.dust_ratio.toFixed(1)} %</div>
            <div>实时功率</div><div className="text-right">{selected.power_kw.toFixed(2)} kW</div>
            <div>Health</div><div className="text-right">{selected.pv_health_score.toFixed(1)}</div>
          </div>
          {selected.fault_reason && (
            <div className="mt-2 rounded bg-red-500/10 px-2 py-1 text-[11px] text-red-300">
              {selected.fault_reason}
            </div>
          )}
        </div>
      )}

      <div className="absolute bottom-3 left-3 flex gap-3 text-[10px] font-mono text-slate-400">
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: "#10B981" }} />正常</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: "#F59E0B" }} />积灰</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: "#EF4444" }} />热斑</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: "#38BDF8" }} />AI 高亮</span>
      </div>
    </div>
  );
}
