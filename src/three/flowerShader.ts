import * as THREE from 'three';

export function createFlowerShaderMaterial(atlasTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: atlasTexture },
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uBloom: { value: 0 },
      uPixelScale: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aScatterPos;
      attribute vec3 aBudPos;
      attribute vec3 aBloomPos;
      attribute vec3 aColorBud;
      attribute vec3 aColorBloom;
      attribute vec3 aFlyColor;
      attribute vec4 aLangUV;
      attribute vec4 aMeta; // x: aspect, y: scale, z: delay, w: partLayer (0..1 petals, 2.0 stem/leaves/core)
      attribute vec2 aTilt; // x: tiltAngle, y: seed

      uniform float uTime;
      uniform float uAssemble;
      uniform float uBloom;
      uniform float uPixelScale;

      varying vec2 vAtlasUv;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float aspect = aMeta.x;
        float baseScale = aMeta.y;
        float delay = aMeta.z;
        float partLayer = aMeta.w;
        float tiltAngle = aTilt.x;
        float seed = aTilt.y;

        // Per-particle assembly progress (smooth curve from scatter into flower)
        float rawArrive = clamp((uAssemble - delay) / 0.24, 0.0, 1.0);
        // Smooth cubic ease-out
        float arrive = 1.0 - pow(1.0 - rawArrive, 3.0);

        // Visibility ramp right as particle enters stream
        float appear = smoothstep(0.0, 0.14, rawArrive);

        // Outer petals (partLayer ~ 1.0) unfurl slightly ahead of inner petals (partLayer ~ 0.0)
        float petalDelay = (1.0 - clamp(partLayer, 0.0, 1.0)) * 0.36;
        float bloomT = partLayer > 1.5
          ? smoothstep(0.0, 0.85, uBloom)
          : smoothstep(petalDelay, petalDelay + 0.64, uBloom);
        // Smooth S-curve for organic petal unfurling
        bloomT = bloomT * bloomT * (3.0 - 2.0 * bloomT);

        // Target flower position (bud -> bloom)
        vec3 flowerPos = mix(aBudPos, aBloomPos, bloomT);

        // Gentle organic breathing & breeze sway once settled
        float swayAmp = (0.008 + clamp(partLayer, 0.0, 1.0) * 0.012) * arrive;
        flowerPos.x += sin(uTime * 1.15 + seed * 6.2831 + flowerPos.y * 1.4) * swayAmp;
        flowerPos.y += cos(uTime * 0.95 + seed * 4.7123 + flowerPos.x * 1.2) * swayAmp * 0.6;
        flowerPos.z += sin(uTime * 1.05 + seed * 5.3) * swayAmp;

        // Swirl arc while flying inward from scatterPos -> flowerPos
        float arcLift = sin(arrive * 3.14159265);
        float swirlSign = seed > 0.5 ? 1.0 : -1.0;
        vec3 midArc = vec3(
          swirlSign * 0.45 * arcLift,
          arcLift * (0.65 + seed * 0.65),
          cos(seed * 6.2831) * 0.7 * arcLift
        );

        vec3 worldCenter = mix(aScatterPos, flowerPos, arrive) + midArc * (1.0 - arrive);

        // Camera billboard basis extracted from viewMatrix
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

        // Horizontal while flying in; gently tilted along petal curvature once settled
        float activeTilt = tiltAngle * arrive * (0.25 + 0.75 * bloomT);
        float cT = cos(activeTilt);
        float sT = sin(activeTilt);
        vec3 quadRight = camRight * cT + camUp * sT;
        vec3 quadUp    = -camRight * sT + camUp * cT;

        // Slightly larger scale while flying in so distant words are vivid and readable
        float flyScaleBoost = mix(1.85, 1.0, arrive);
        float h = baseScale * flyScaleBoost * uPixelScale * (0.35 + 0.65 * appear);
        float w = h * aspect;

        vec3 vertexWorld = worldCenter
          + quadRight * (position.x * w)
          + quadUp * (position.y * h);

        vec4 mvPosition = viewMatrix * vec4(vertexWorld, 1.0);
        float camDist = -mvPosition.z;

        // Graceful near-camera fade so macro zoom (00:10-00:14) never clips abruptly
        float nearFade = smoothstep(0.16, 0.52, camDist);
        float farFade = 1.0 - smoothstep(14.0, 22.0, camDist);

        // Color transition: flyColor -> budColor -> bloomColor
        vec3 settledColor = mix(aColorBud, aColorBloom, bloomT);
        // Subtle luminescence boost during macro proximity and bud assembly
        float flyMix = smoothstep(0.35, 0.96, arrive);
        vColor = mix(aFlyColor * 1.15, settledColor, flyMix);

        // Slight silver-white clarity boost when camera zooms very close to words (00:11 - 00:14)
        float macroHighlight = (1.0 - smoothstep(0.7, 2.2, camDist)) * 0.38;
        vColor = mix(vColor, vec3(1.0, 0.94, 0.97), macroHighlight * (partLayer <= 1.5 ? 1.0 : 0.35));

        vAlpha = appear * nearFade * farFade * mix(0.92, 0.95, arrive);

        // Map unit quad UV [0..1] to the exact language cell inside the atlas
        vAtlasUv = vec2(
          aLangUV.x + uv.x * aLangUV.z,
          aLangUV.y + uv.y * aLangUV.w
        );

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;

      varying vec2 vAtlasUv;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uMap, vAtlasUv);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.03) discard;

        // Crisp luminous text coloring
        vec3 finalRgb = vColor * (0.92 + tex.rgb * 0.28);
        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}

/**
 * Soft radial glow halo positioned inside the bud / flower heart during early assembly (00:00 - 00:04).
 */
export function createCoreGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uIntensity: { value: 1.0 },
      uColorInner: { value: new THREE.Color('#ff88d1') },
      uColorOuter: { value: new THREE.Color('#be185d') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity;
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      varying vec2 vUv;

      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float glow = exp(-d * d * 4.2) * smoothstep(1.0, 0.0, d);
        vec3 col = mix(uColorOuter, uColorInner, exp(-d * d * 6.0));
        gl_FragColor = vec4(col * glow * uIntensity, glow * uIntensity * 0.55);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
}
