import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTextAtlas } from './textAtlas';
import { buildFlowerGeometry } from './flowerGeometry';
import { createCoreGlowMaterial, createFlowerShaderMaterial } from './flowerShader';
import {
  evaluateChoreography,
  SEQUENCE_DURATION,
  type ChoreographyState,
} from './choreography';

export interface HudSnapshot {
  time: number;
  sentencesCount: number;
  languagesCount: number;
  assemblyComplete: boolean;
  quoteOpacity: number;
  activePhases: {
    bud: boolean;
    stem: boolean;
    bloom: boolean;
    quote: boolean;
  };
  currentPhase: 'bud' | 'stem' | 'bloom' | 'quote';
  userOrbiting: boolean;
}

interface FlowerSceneProps {
  isPlaying: boolean;
  seekTime: number | null;
  onSeekConsumed: () => void;
  resumeTourNonce: number;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onUserOrbitChange: (isOrbiting: boolean) => void;
  onSequenceEnd: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function FlowerScene({
  isPlaying,
  seekTime,
  onSeekConsumed,
  resumeTourNonce,
  onHudUpdate,
  onUserOrbitChange,
  onSequenceEnd,
}: FlowerSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Mutable refs so React prop changes never tear down WebGL context
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const callbacksRef = useRef({
    onSeekConsumed,
    onHudUpdate,
    onUserOrbitChange,
    onSequenceEnd,
  });
  callbacksRef.current = {
    onSeekConsumed,
    onHudUpdate,
    onUserOrbitChange,
    onSequenceEnd,
  };

  const timelineRef = useRef({
    time: 0,
    userOrbiting: false,
    endedSignaled: false,
  });

  // Handle explicit seek requests from phase scrubber
  useEffect(() => {
    if (seekTime !== null) {
      timelineRef.current.time = THREE.MathUtils.clamp(seekTime, 0, SEQUENCE_DURATION);
      timelineRef.current.userOrbiting = false;
      timelineRef.current.endedSignaled = seekTime >= SEQUENCE_DURATION;
      callbacksRef.current.onUserOrbitChange(false);
      callbacksRef.current.onSeekConsumed();
    }
  }, [seekTime]);

  // Handle "Resume Tour" button
  useEffect(() => {
    if (resumeTourNonce > 0) {
      timelineRef.current.userOrbiting = false;
      callbacksRef.current.onUserOrbitChange(false);
    }
  }, [resumeTourNonce]);

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    let disposed = false;
    let frameId = 0;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.05, 80);
    camera.position.set(0, -0.35, 6.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mountEl.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 0.65;
    controls.maxDistance = 12.5;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.target.set(0, -0.52, 0);

    const handleControlStart = () => {
      if (!timelineRef.current.userOrbiting) {
        timelineRef.current.userOrbiting = true;
        callbacksRef.current.onUserOrbitChange(true);
      }
    };
    controls.addEventListener('start', handleControlStart);

    // Build atlas & 22,186-particle flower once fonts are ready
    let flowerMesh: THREE.Mesh | null = null;
    let flowerMat: THREE.ShaderMaterial | null = null;
    let glowMesh: THREE.Mesh | null = null;
    let glowMat: THREE.ShaderMaterial | null = null;
    let atlasTexture: THREE.Texture | null = null;

    // Optional high-threshold bloom on GPU (skipped on software WebGL per Three.js directives)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.28, // subtle luminous halo without blurring text
        0.42,
        0.74,
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    }

    const state: ChoreographyState = {
      time: 0,
      assemble: 0.165,
      bloom: 0,
      coreGlow: 1,
      quoteOpacity: 0,
      sentencesCount: 4082,
      languagesCount: 117,
      assemblyComplete: false,
      activePhases: { bud: true, stem: false, bloom: false, quote: false },
      currentPhase: 'bud',
      cameraPos: new THREE.Vector3(0, -0.35, 6.2),
      cameraTarget: new THREE.Vector3(0, -0.52, 0),
    };

    const initGeometry = async () => {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } catch {
        // Proceed with system fonts if font readiness rejects
      }
      if (disposed) return;

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const atlas = buildTextAtlas(maxAniso, isSoftwareGl);
      atlasTexture = atlas.texture;

      const { geometry } = buildFlowerGeometry(atlas);
      flowerMat = createFlowerShaderMaterial(atlas.texture);
      flowerMesh = new THREE.Mesh(geometry, flowerMat);
      flowerMesh.frustumCulled = false;
      flowerMesh.renderOrder = 2;
      scene.add(flowerMesh);

      // Soft radial core glow behind bud during assembly
      const glowGeo = new THREE.PlaneGeometry(3.2, 3.2);
      glowMat = createCoreGlowMaterial();
      glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.position.set(0, 0.35, -0.15);
      glowMesh.renderOrder = 1;
      scene.add(glowMesh);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    void initGeometry();

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };

    const handleContextRestored = () => {
      if (!disposed) tick();
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const handleResize = () => {
      if (!mountEl || disposed) return;
      const w = mountEl.clientWidth || window.innerWidth;
      const h = mountEl.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Software WebGL frame pacing via fenceSync (per Three.js skill)
    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastNow = performance.now();
    let elapsedTotal = 0;
    let lastHudPush = -1;

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const rawDt = (now - lastNow) / 1000;
      lastNow = now;
      const dt = Math.min(rawDt, 0.1);
      elapsedTotal += dt;

      if (isPlayingRef.current) {
        if (timelineRef.current.time < SEQUENCE_DURATION) {
          timelineRef.current.time = Math.min(
            SEQUENCE_DURATION,
            timelineRef.current.time + dt,
          );
          if (
            timelineRef.current.time >= SEQUENCE_DURATION &&
            !timelineRef.current.endedSignaled
          ) {
            timelineRef.current.endedSignaled = true;
            callbacksRef.current.onSequenceEnd();
          }
        }
      }

      const aspect = camera.aspect || 1;
      evaluateChoreography(timelineRef.current.time, aspect, state);

      if (flowerMat) {
        flowerMat.uniforms.uTime.value = elapsedTotal;
        flowerMat.uniforms.uAssemble.value = state.assemble;
        flowerMat.uniforms.uBloom.value = state.bloom;
        flowerMat.uniforms.uPixelScale.value = aspect < 0.75 ? 1.15 : 1.0;
      }

      if (glowMat && glowMesh) {
        glowMat.uniforms.uIntensity.value = state.coreGlow * 0.72;
        glowMesh.quaternion.copy(camera.quaternion);
      }

      // Guided camera choreography unless user is actively orbiting
      if (!timelineRef.current.userOrbiting) {
        const dampFactor = isSoftwareGl ? 1.0 : 1 - Math.exp(-7.5 * dt);
        camera.position.lerp(state.cameraPos, dampFactor);
        controls.target.lerp(state.cameraTarget, dampFactor);
      }
      controls.update();

      // Throttle React HUD updates slightly (~25fps) while WebGL runs at full framerate
      if (now - lastHudPush > 40) {
        lastHudPush = now;
        callbacksRef.current.onHudUpdate({
          time: state.time,
          sentencesCount: state.sentencesCount,
          languagesCount: state.languagesCount,
          assemblyComplete: state.assemblyComplete,
          quoteOpacity: state.quoteOpacity,
          activePhases: { ...state.activePhases },
          currentPhase: state.currentPhase,
          userOrbiting: timelineRef.current.userOrbiting,
        });
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      // Render first frame swiftly, then pace
      frameId = requestAnimationFrame(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      if (flowerMesh) {
        flowerMesh.geometry.dispose();
        scene.remove(flowerMesh);
      }
      if (flowerMat) flowerMat.dispose();
      if (glowMesh) {
        glowMesh.geometry.dispose();
        scene.remove(glowMesh);
      }
      if (glowMat) glowMat.dispose();
      if (atlasTexture) atlasTexture.dispose();
      if (composer) composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D flower composed of 22,186 instances of I love you in 117 languages"
    />
  );
}
