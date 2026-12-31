import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Activity, Heart, Eye, Sparkles } from 'lucide-react';

interface MedicalHeartBackgroundProps {
  interactive?: boolean;
  bpm?: number;
}

export default function MedicalHeartBackground({ bpm = 72 }: MedicalHeartBackgroundProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [currentBpm, setCurrentBpm] = useState(bpm);

  const bpmRef = useRef(bpm);
  bpmRef.current = currentBpm;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // --- Scene, Camera, Renderer ---
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060d1d, 0.025);

    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.set(0, 0, 26);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // --- Create 3D Heart Geometry (Volumetric Particle Lattice & Mesh) ---
    const heartGroup = new THREE.Group();
    scene.add(heartGroup);

    // Position heart slightly elevated / background center
    heartGroup.position.set(0, 0.5, 0);

    // 1. Generate Parametric 3D Heart Particle Cloud
    const particleCount = 2800;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const originalPositions: number[] = [];
    const sizes = new Float32Array(particleCount);

    const colorCore = new THREE.Color(0xef4444); // Crimson red
    const colorAura = new THREE.Color(0x06b6d4); // Cyan holographic
    const colorPulse = new THREE.Color(0xec4899); // Magenta glow

    for (let i = 0; i < particleCount; i++) {
      // Parametric 3D Heart Equation
      const t = Math.PI * (Math.random() * 2 - 1);
      const u = Math.PI * (Math.random() - 0.5);
      const r = Math.pow(Math.random(), 0.4); // Volume distribution

      // 3D Heart coordinates formula
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const z = (Math.sin(u) * Math.cos(t) * 12 + (Math.random() - 0.5) * 4) * Math.sin(t);

      const scale = 0.26 * (0.85 + r * 0.3);
      const px = x * scale;
      const py = y * scale;
      const pz = z * scale;

      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;

      originalPositions.push(px, py, pz);

      // Color gradient (from core to cyan aura)
      const distFromCenter = Math.sqrt(px * px + py * py + pz * pz) / 4.5;
      const mixedColor = colorCore.clone().lerp(distFromCenter > 0.6 ? colorAura : colorPulse, distFromCenter);
      colors[i * 3] = mixedColor.r;
      colors[i * 3 + 1] = mixedColor.g;
      colors[i * 3 + 2] = mixedColor.b;

      sizes[i] = Math.random() * 2.5 + 1.2;
    }

    const heartGeo = new THREE.BufferGeometry();
    heartGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    heartGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    heartGeo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    // Custom Particle Shader Material with soft glow
    const particleTexture = createGlowTexture();
    const heartMat = new THREE.PointsMaterial({
      size: 0.16,
      map: particleTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const heartPoints = new THREE.Points(heartGeo, heartMat);
    heartGroup.add(heartPoints);

    // 2. Wireframe / Inner Cardiac Lattice Structure
    const innerShape = new THREE.Shape();
    // 2D heart path
    const x0 = 0, y0 = 0;
    innerShape.moveTo(x0, y0);
    innerShape.bezierCurveTo(x0, y0 + 1.8, x0 - 2.8, y0 + 1.8, x0 - 2.8, y0);
    innerShape.bezierCurveTo(x0 - 2.8, y0 - 1.8, x0 - 1.2, y0 - 3.2, x0, y0 - 4.5);
    innerShape.bezierCurveTo(x0 + 1.2, y0 - 3.2, x0 + 2.8, y0 - 1.8, x0 + 2.8, y0);
    innerShape.bezierCurveTo(x0 + 2.8, y0 + 1.8, x0, y0 + 1.8, x0, y0);

    const extrudeSettings = {
      depth: 1.8,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 2,
      bevelSize: 0.8,
      bevelThickness: 0.8
    };

    const meshGeo = new THREE.ExtrudeGeometry(innerShape, extrudeSettings);
    meshGeo.center();

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending
    });
    const heartWireMesh = new THREE.Mesh(meshGeo, wireMat);
    heartWireMesh.scale.set(0.65, 0.65, 0.65);
    heartGroup.add(heartWireMesh);

    // 3. Floating 3D Medical Crosses (+) in the Background
    const crossGroup = new THREE.Group();
    scene.add(crossGroup);

    const crossMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      wireframe: true
    });

    const crosses: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) {
      const crossGeo = createCrossGeometry(0.3, 0.08, 0.08);
      const cross = new THREE.Mesh(crossGeo, crossMat.clone());
      cross.position.set(
        (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 25,
        (Math.random() - 0.5) * 20 - 5
      );
      cross.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      crossGroup.add(cross);
      crosses.push(cross);
    }

    // 4. Ambient Glowing Neural / Arterial Connecting Lines
    const lineGeo = new THREE.BufferGeometry();
    const linePositions: number[] = [];
    for (let i = 0; i < 60; i++) {
      const p1 = Math.floor(Math.random() * particleCount);
      const p2 = Math.floor(Math.random() * particleCount);
      const x1 = positions[p1 * 3];
      const y1 = positions[p1 * 3 + 1];
      const z1 = positions[p1 * 3 + 2];
      const x2 = positions[p2 * 3];
      const y2 = positions[p2 * 3 + 1];
      const z2 = positions[p2 * 3 + 2];

      const dist = Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2 + (z1 - z2) ** 2);
      if (dist < 2.2) {
        linePositions.push(x1, y1, z1, x2, y2, z2);
      }
    }
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending
    });
    const innerLines = new THREE.LineSegments(lineGeo, lineMat);
    heartGroup.add(innerLines);

    // 5. Surrounding Concentric Cardiac Resonance Rings
    const ringGeo = new THREE.RingGeometry(4.8, 4.88, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const pulseRing1 = new THREE.Mesh(ringGeo, ringMat);
    const pulseRing2 = new THREE.Mesh(ringGeo.clone(), ringMat.clone());
    pulseRing1.rotation.x = Math.PI / 2.3;
    pulseRing2.rotation.y = Math.PI / 3;
    heartGroup.add(pulseRing1);
    heartGroup.add(pulseRing2);

    // --- Mouse & Touch Parallax Interaction ---
    let mouseX = 0;
    let mouseY = 0;
    let targetRotationX = 0;
    let targetRotationY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
      targetRotationY = mouseX * 0.45;
      targetRotationX = mouseY * 0.35;
    };

    window.addEventListener('mousemove', handleMouseMove);

    // --- Resize Handler ---
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    // --- Animation Loop ---
    let animationFrameId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      const elapsedTime = clock.getElapsedTime();
      const currentBpmValue = bpmRef.current || 72;
      const bps = currentBpmValue / 60; // Beats per second
      const beatPeriod = 1 / bps;
      const beatTime = (elapsedTime % beatPeriod) / beatPeriod;

      // Realistic cardiac systolic double-beat curve (lub-dub pulse)
      let heartScale = 1.0;
      let pulseGlow = 0.85;

      if (beatTime < 0.12) {
        // First contraction (Systole - Lub)
        heartScale = 1.0 + Math.sin((beatTime / 0.12) * Math.PI) * 0.16;
        pulseGlow = 1.0 + Math.sin((beatTime / 0.12) * Math.PI) * 0.5;
      } else if (beatTime >= 0.18 && beatTime < 0.32) {
        // Second contraction (Diastole - Dub)
        const subTime = (beatTime - 0.18) / 0.14;
        heartScale = 1.0 + Math.sin(subTime * Math.PI) * 0.1;
        pulseGlow = 1.0 + Math.sin(subTime * Math.PI) * 0.35;
      } else {
        // Resting recovery
        heartScale = 1.0;
        pulseGlow = 0.85;
      }

      // Apply cardiac heartbeat pulse to group
      heartGroup.scale.set(heartScale, heartScale, heartScale);
      heartMat.opacity = 0.8 * pulseGlow;

      // Smooth mouse rotation damping
      heartGroup.rotation.y += (targetRotationY - heartGroup.rotation.y) * 0.04 + 0.003;
      heartGroup.rotation.x += (targetRotationX - heartGroup.rotation.x) * 0.04;
      heartGroup.rotation.z = Math.sin(elapsedTime * 0.5) * 0.04;

      // Rotate resonance rings
      pulseRing1.rotation.z += 0.008;
      pulseRing2.rotation.z -= 0.006;
      pulseRing1.scale.setScalar(1 + (heartScale - 1) * 1.5);
      pulseRing2.scale.setScalar(1 + (heartScale - 1) * 1.2);

      // Animate floating medical crosses
      crosses.forEach((c, idx) => {
        c.rotation.x += 0.008 * (idx % 2 === 0 ? 1 : -1);
        c.rotation.y += 0.01;
        c.position.y += Math.sin(elapsedTime * 0.8 + idx) * 0.005;
      });

      // Camera breathing drift
      camera.position.x = Math.sin(elapsedTime * 0.3) * 0.5;
      camera.position.y = Math.cos(elapsedTime * 0.25) * 0.4;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    animate();

    // Cleanup
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      if (container && renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      heartGeo.dispose();
      heartMat.dispose();
      meshGeo.dispose();
      wireMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
      {/* Three.js 3D WebGL Canvas */}
      <div ref={containerRef} className="absolute inset-0 pointer-events-none" />

      {/* Cyber-Medical Gradient Overlay for text contrast & glassmorphism */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-900/60 to-slate-950/90 pointer-events-none backdrop-blur-[0.5px]" />

      {/* Ambient Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.07] pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, #0ea5e9 1px, transparent 1px),
            linear-gradient(to bottom, #0ea5e9 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px'
        }}
      />

      {/* Live ECG Heart Rate Monitor Widget (Bottom Right) */}
      <div className="absolute bottom-4 right-4 pointer-events-auto z-10 hidden sm:flex items-center gap-3 bg-slate-900/85 backdrop-blur-md border border-cyan-500/30 rounded-2xl px-4 py-2 text-white shadow-elevated">
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
        </div>

        <div className="text-left border-r border-slate-700 pr-3">
          <div className="text-[9px] uppercase tracking-wider font-bold text-cyan-300">Cardiac Telemetry</div>
          <div className="text-xs font-mono font-bold text-white flex items-center gap-1">
            <span>{currentBpm}</span> <span className="text-[10px] text-gray-400 font-normal">BPM</span>
          </div>
        </div>

        {/* Interactive BPM toggles */}
        <div className="flex items-center gap-1">
          {[
            { label: 'Normal', bpm: 72 },
            { label: 'Active', bpm: 95 },
            { label: 'Resting', bpm: 60 }
          ].map(opt => (
            <button
              key={opt.label}
              onClick={() => setCurrentBpm(opt.bpm)}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-all ${
                currentBpm === opt.bpm
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'bg-slate-800 text-gray-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Helper: Circular Glow Texture Generator for Particles
function createGlowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.25, 'rgba(56, 189, 248, 0.85)');
    gradient.addColorStop(0.65, 'rgba(239, 68, 68, 0.35)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

// Helper: 3D Medical Cross Geometry
function createCrossGeometry(length = 0.5, width = 0.12, depth = 0.12): THREE.BufferGeometry {
  const horizontal = new THREE.BoxGeometry(length, width, depth);
  const vertical = new THREE.BoxGeometry(width, length, depth);
  // Simple box representation
  return horizontal;
}
