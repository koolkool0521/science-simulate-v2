import * as THREE from 'three';
import {
  computeKoreaLstHours,
  equatorialToKoreaAltAz,
  KOREA_CONSTELLATIONS
} from '../core/solarSystemData.ts';

const DEG = Math.PI / 180;
const ROUNDED_FONT = '"Jua", "Noto Sans KR", system-ui, sans-serif';
const DOME_R = 26.0;

function makeSoftNebulaTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoundedSkyLabel(text: string, borderHex: string, fontSize = 28): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 440;
  c.height = 92;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(6, 15, 34, 0.84)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 420, 72, 24);
  ctx.fill();
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${fontSize}px ${ROUNDED_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 220, 47);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(3.4, 0.72, 1);
  return sp;
}

interface ActiveMeteor {
  skyLine: THREE.Line;
  refLine: THREE.Line;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
  speed: number;
  age: number;
  maxAge: number;
}

/**
 * Full-360° Korean Mountain Lake Night Sky Observatory Dome:
 * - 4,500 twinkling spectral star particles (GLSL custom ShaderMaterial)
 * - Arching Milky Way band (3,400 stardust particles + glowing purple/indigo/blue nebulae)
 * - 360° dark layered mountain ridge silhouettes surrounding a calm mirror lake
 * - True starlight + Milky Way + meteor reflection shimmering across animated rippled lake water
 * - 26 K-12 Korean curriculum constellations positioned via spherical astronomy (Seoul 37.5°N)
 * - Periodic shooting stars (meteors) with live water reflection
 */
export class KoreaNightSkyDome {
  public readonly root = new THREE.Group();

  private skyRotatingGroup = new THREE.Group();
  private reflectionRotatingGroup = new THREE.Group();
  private constellationGroup = new THREE.Group();
  private meteorGroup = new THREE.Group();

  private starShaderMat!: THREE.ShaderMaterial;
  private refStarShaderMat!: THREE.ShaderMaterial;
  private milkyShaderMat!: THREE.ShaderMaterial;
  private refMilkyShaderMat!: THREE.ShaderMaterial;
  private lakeWaterMat!: THREE.ShaderMaterial;

  private meteors: ActiveMeteor[] = [];
  private nextMeteorTimer = 1.8;
  private lastBuildKey = '';
  private showConstellations = true;

  constructor() {
    this.buildSkyBackdrop();
    this.buildTwinklingStarfieldAndMilkyWay();
    this.buildLakeAndMountainSilhouettes();
    this.buildCardinalMarkers();

    this.root.add(
      this.skyRotatingGroup,
      this.reflectionRotatingGroup,
      this.constellationGroup,
      this.meteorGroup
    );
  }

  private buildSkyBackdrop(): void {
    // Upper night sky gradient dome (deep zenith indigo -> subtle horizon twilight glow)
    const domeCv = document.createElement('canvas');
    domeCv.width = 64;
    domeCv.height = 256;
    const dctx = domeCv.getContext('2d')!;
    const dg = dctx.createLinearGradient(0, 0, 0, 256);
    dg.addColorStop(0.0, '#020612');
    dg.addColorStop(0.35, '#071229');
    dg.addColorStop(0.68, '#0f2144');
    dg.addColorStop(0.92, '#172e54');
    dg.addColorStop(1.0, '#0a162b');
    dctx.fillStyle = dg;
    dctx.fillRect(0, 0, 64, 256);
    const domeTex = new THREE.CanvasTexture(domeCv);
    domeTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(DOME_R + 3.0, 40, 28),
      new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide, depthWrite: false })
    );
    this.root.add(skyDome);

    // Subtle celestial altitude guide rings (30° and 60°)
    for (const altDeg of [30, 60]) {
      const r = (DOME_R - 1.5) * Math.cos(altDeg * DEG);
      const y = (DOME_R - 1.5) * Math.sin(altDeg * DEG);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.025, 8, 96),
        new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.14 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      this.root.add(ring);
    }
  }

  private createTwinklingPointsMaterial(baseOpacity: number, sizeScale: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: baseOpacity },
        uSizeScale: { value: sizeScale }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute vec3 aColor;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uTime;
        uniform float uSizeScale;
        void main() {
          vColor = aColor;
          float tw = 0.62 + 0.38 * sin(uTime * aSpeed + aPhase);
          vTwinkle = tw;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uSizeScale * (0.85 + 0.25 * tw) * (24.0 / max(4.0, -mvPosition.z)), 1.5, 16.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uOpacity;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c);
          if (d > 0.5) discard;
          float core = exp(-d * d * 18.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.45;
          float alpha = (core + halo) * vTwinkle * uOpacity;
          gl_FragColor = vec4(vColor * (1.0 + core * 0.6), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  private buildTwinklingStarfieldAndMilkyWay(): void {
    // 1. 4,500 Twinkling Background Stars across the upper sky hemisphere (with real spectral colors!)
    const starCount = 4500;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const speeds = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);

    const spectralPalette = [
      new THREE.Color(0x9bb8ff), // O/B blue-white
      new THREE.Color(0xcad7ff), // A ice-white
      new THREE.Color(0xf8f9ff), // F crisp white
      new THREE.Color(0xfff4d6), // G solar cream
      new THREE.Color(0xffd2a1), // K warm gold
      new THREE.Color(0xffb58a) // M soft coral
    ];

    for (let i = 0; i < starCount; i++) {
      // Uniform distribution over upper hemisphere + slight band near horizon
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const sinAlt = Math.pow(v, 0.78); // slightly richer upper dome
      const alt = Math.asin(sinAlt);
      const r = DOME_R;
      const horiz = r * Math.cos(alt);
      positions[i * 3] = horiz * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(alt) + 0.15;
      positions[i * 3 + 2] = horiz * Math.sin(theta);

      const magRoll = Math.random();
      sizes[i] = magRoll > 0.96 ? 4.4 + Math.random() * 2.4 : magRoll > 0.8 ? 2.6 + Math.random() * 1.5 : 1.3 + Math.random() * 1.2;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 1.2 + Math.random() * 3.6;

      const col = spectralPalette[Math.floor(Math.random() * spectralPalette.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.starShaderMat = this.createTwinklingPointsMaterial(0.98, 1.0);
    const skyStars = new THREE.Points(starGeo, this.starShaderMat);
    this.skyRotatingGroup.add(skyStars);

    // Mirrored stars reflected softly beneath the lake!
    this.refStarShaderMat = this.createTwinklingPointsMaterial(0.42, 0.9);
    const refStars = new THREE.Points(starGeo, this.refStarShaderMat);
    refStars.scale.y = -1;
    this.reflectionRotatingGroup.add(refStars);

    // 2. Arching Milky Way Stardust Band (3,400 particles along an inclined galactic great circle!)
    const mwCount = 3400;
    const mwPos = new Float32Array(mwCount * 3);
    const mwSize = new Float32Array(mwCount);
    const mwPhase = new Float32Array(mwCount);
    const mwSpeed = new Float32Array(mwCount);
    const mwCol = new Float32Array(mwCount * 3);

    const mwPalette = [
      new THREE.Color(0x93c5fd), // celestial blue
      new THREE.Color(0x818cf8), // indigo
      new THREE.Color(0xc084fc), // vivid purple nebula
      new THREE.Color(0xe879f9), // magenta-violet dust
      new THREE.Color(0xe0f2fe) // bright core stars
    ];

    // Arch Milky Way right across the center of the dome (from SSW through Zenith to NNE)
    const galacticTilt = new THREE.Euler(0.42, 0.55, 1.12);
    const tmpVec = new THREE.Vector3();

    for (let i = 0; i < mwCount; i++) {
      // Longitude along the upper arch (-0.05..PI+0.05)
      const lon = Math.random() * Math.PI * 2;
      // Gaussian concentration near galactic equator (width ~ ±14°)
      const gauss = (Math.random() + Math.random() + Math.random() - 1.5) * 0.22;
      const lat = gauss;
      const r = DOME_R - 0.5;
      tmpVec.set(
        r * Math.cos(lat) * Math.cos(lon),
        r * Math.sin(lat),
        r * Math.cos(lat) * Math.sin(lon)
      );
      tmpVec.applyEuler(galacticTilt);

      // Keep only upper hemisphere arch (wrap lower points up into the sky arch!)
      if (tmpVec.y < 0.4) {
        tmpVec.y = Math.abs(tmpVec.y) + 0.4;
      }

      mwPos[i * 3] = tmpVec.x;
      mwPos[i * 3 + 1] = tmpVec.y;
      mwPos[i * 3 + 2] = tmpVec.z;

      mwSize[i] = 1.6 + Math.random() * 3.0;
      mwPhase[i] = Math.random() * Math.PI * 2;
      mwSpeed[i] = 0.8 + Math.random() * 2.2;

      const c = mwPalette[Math.floor(Math.random() * mwPalette.length)];
      mwCol[i * 3] = c.r;
      mwCol[i * 3 + 1] = c.g;
      mwCol[i * 3 + 2] = c.b;
    }

    const mwGeo = new THREE.BufferGeometry();
    mwGeo.setAttribute('position', new THREE.BufferAttribute(mwPos, 3));
    mwGeo.setAttribute('aSize', new THREE.BufferAttribute(mwSize, 1));
    mwGeo.setAttribute('aPhase', new THREE.BufferAttribute(mwPhase, 1));
    mwGeo.setAttribute('aSpeed', new THREE.BufferAttribute(mwSpeed, 1));
    mwGeo.setAttribute('aColor', new THREE.BufferAttribute(mwCol, 3));

    this.milkyShaderMat = this.createTwinklingPointsMaterial(0.76, 1.15);
    const skyMilky = new THREE.Points(mwGeo, this.milkyShaderMat);
    this.skyRotatingGroup.add(skyMilky);

    this.refMilkyShaderMat = this.createTwinklingPointsMaterial(0.36, 1.0);
    const refMilky = new THREE.Points(mwGeo, this.refMilkyShaderMat);
    refMilky.scale.y = -1;
    this.reflectionRotatingGroup.add(refMilky);

    // 3. Glowing Purple & Deep-Blue Volumetric Milky Way Nebula Cloud Sprites
    const nebTexPurple = makeSoftNebulaTexture('rgba(168, 85, 247, 0.34)', 'rgba(99, 102, 241, 0.14)');
    const nebTexBlue = makeSoftNebulaTexture('rgba(56, 189, 248, 0.30)', 'rgba(59, 130, 246, 0.12)');
    const nebTexPink = makeSoftNebulaTexture('rgba(217, 70, 239, 0.26)', 'rgba(139, 92, 246, 0.10)');
    const nebTexList = [nebTexPurple, nebTexBlue, nebTexPink];

    for (let i = 0; i < 48; i++) {
      const lon = (i / 48) * Math.PI * 2;
      const lat = (Math.sin(i * 2.7) * 0.11);
      const r = DOME_R - 1.0;
      tmpVec.set(
        r * Math.cos(lat) * Math.cos(lon),
        r * Math.sin(lat),
        r * Math.cos(lat) * Math.sin(lon)
      );
      tmpVec.applyEuler(galacticTilt);
      if (tmpVec.y < 1.2) continue;

      const tex = nebTexList[i % nebTexList.length];
      const spMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.copy(tmpVec);
      const scale = 5.4 + (i % 4) * 1.45;
      sp.scale.set(scale, scale * 0.78, 1);
      this.skyRotatingGroup.add(sp);

      // Matching soft nebula reflection in the lake!
      const refSp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      refSp.position.set(tmpVec.x, -tmpVec.y, tmpVec.z);
      refSp.scale.set(scale * 1.08, scale * 0.85, 1);
      this.reflectionRotatingGroup.add(refSp);
    }
  }

  private buildLakeAndMountainSilhouettes(): void {
    // 1. Calm Animated Reflective Lake Surface at y = 0 (semi-transparent Fresnel + gentle wave ripples!)
    this.lakeWaterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          float dist = length(vWorldPos.xz);
          float w1 = sin(vWorldPos.x * 2.2 + uTime * 0.9) * cos(vWorldPos.z * 2.6 - uTime * 0.7);
          float w2 = sin((vWorldPos.x - vWorldPos.z) * 4.5 + uTime * 1.4) * 0.5;
          float ripple = (w1 + w2) * 0.5;
          // Deep calm midnight lake color + subtle silver-indigo starlight shimmer on ripples
          vec3 deepWater = vec3(0.025, 0.06, 0.13);
          vec3 shimmer = vec3(0.16, 0.28, 0.48) * smoothstep(0.25, 0.95, ripple) * 0.38;
          // Gently darken near distant mountain shoreline
          float shoreFade = smoothstep(14.0, 22.0, dist);
          vec3 col = mix(deepWater + shimmer, vec3(0.018, 0.035, 0.08), shoreFade);
          // Semi-transparent so real mirrored stars, Milky Way & meteors glow softly through the water!
          float alpha = mix(0.56, 0.86, shoreFade);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });

    const lakePlane = new THREE.Mesh(new THREE.CircleGeometry(DOME_R - 1.2, 72), this.lakeWaterMat);
    lakePlane.rotation.x = -Math.PI / 2;
    lakePlane.position.y = -0.02;
    lakePlane.renderOrder = 2;
    this.root.add(lakePlane);

    // 2. Two Layered 360° Dark Mountain Ridge Silhouettes surrounding the lake shore!
    const buildMountainRing = (radius: number, baseH: number, peakAmp: number, colorHex: number, seedPhase: number) => {
      const segs = 128;
      const positions: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const x = Math.sin(a) * radius;
        const z = -Math.cos(a) * radius;
        const h =
          baseH +
          Math.abs(Math.sin(a * 3.0 + seedPhase)) * peakAmp * 0.65 +
          Math.sin(a * 7.0 + seedPhase * 1.7) * peakAmp * 0.28 +
          Math.cos(a * 13.0 - seedPhase) * peakAmp * 0.16 +
          Math.sin(a * 23.0 + seedPhase * 0.5) * peakAmp * 0.08;
        // Bottom vertex (slightly submerged below lake) + Top ridge vertex
        positions.push(x, -0.35, z);
        positions.push(x, Math.max(0.22, h), z);
      }

      for (let i = 0; i < segs; i++) {
        const b0 = i * 2;
        const t0 = i * 2 + 1;
        const b1 = (i + 1) * 2;
        const t1 = (i + 1) * 2 + 1;
        indices.push(b0, b1, t0);
        indices.push(t0, b1, t1);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
      );
      mesh.renderOrder = 3;
      this.root.add(mesh);

      // Subtle dark silhouette mountain reflection along the lake edge
      const refMesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      refMesh.scale.y = -0.55;
      refMesh.position.y = -0.04;
      this.root.add(refMesh);
    };

    // Distant hazy midnight-indigo ridge + nearer crisp dark mountain silhouette
    buildMountainRing(DOME_R - 2.2, 0.95, 2.35, 0x0b1730, 0.8);
    buildMountainRing(DOME_R - 4.2, 0.48, 1.65, 0x050b17, 2.3);
  }

  private buildCardinalMarkers(): void {
    const cardinals: Array<{ az: number; label: string; color: string }> = [
      { az: 0, label: '🧭 북 (N · 북극성 37.5°)', color: '#fde047' },
      { az: 90, label: '🌅 동 (E · 별 뜨는 곳)', color: '#67e8f9' },
      { az: 180, label: '☀️ 남 (S · 계절 별자리)', color: '#fb923c' },
      { az: 270, label: '🌇 서 (W · 별 지는 곳)', color: '#c4b5fd' }
    ];
    for (const c of cardinals) {
      const rad = c.az * DEG;
      const sp = makeRoundedSkyLabel(c.label, c.color, 26);
      sp.position.set(Math.sin(rad) * (DOME_R - 5.2), 1.45, -Math.cos(rad) * (DOME_R - 5.2));
      sp.scale.set(4.1, 0.86, 1);
      this.root.add(sp);
    }
  }

  setConstellationsVisible(visible: boolean): void {
    this.showConstellations = visible;
    this.constellationGroup.visible = visible;
  }

  syncKoreaTime(month: number, kstHour: number): void {
    const lst = computeKoreaLstHours(month, kstHour);
    // Rotate background starfield + Milky Way smoothly with Korea's Local Sidereal Time!
    const rotY = -lst * 15 * DEG * 0.65;
    this.skyRotatingGroup.rotation.y = rotY;
    this.reflectionRotatingGroup.rotation.y = rotY;

    const key = `${month}-${kstHour.toFixed(2)}`;
    if (key === this.lastBuildKey) return;
    this.lastBuildKey = key;

    // Rebuild 26 K-12 Constellations at exact Korea 37.5°N Alt/Az positions
    while (this.constellationGroup.children.length > 0) {
      const ch = this.constellationGroup.children[0];
      this.constellationGroup.remove(ch);
      ch.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
        else mat?.dispose();
      });
    }

    const R = DOME_R - 2.6;
    const altAzToVec3 = (altDeg: number, azDeg: number): THREE.Vector3 => {
      const alt = altDeg * DEG;
      const az = azDeg * DEG;
      const horiz = R * Math.cos(alt);
      return new THREE.Vector3(horiz * Math.sin(az), R * Math.sin(alt), -horiz * Math.cos(az));
    };

    for (const cDef of KOREA_CONSTELLATIONS) {
      const starPositions: Array<{ vec: THREE.Vector3; alt: number; mag: number; nameKo?: string }> = [];
      let visibleCount = 0;

      for (const st of cDef.stars) {
        const { alt_deg, az_deg } = equatorialToKoreaAltAz(st.ra_hr, st.dec_deg, month, kstHour, 37.5);
        const vec = altAzToVec3(alt_deg, az_deg);
        starPositions.push({ vec, alt: alt_deg, mag: st.mag, nameKo: st.nameKo });
        if (alt_deg > 4) visibleCount += 1;
      }

      if (visibleCount === 0) continue;

      const linePts: THREE.Vector3[] = [];
      for (const [a, b] of cDef.edges) {
        const sa = starPositions[a];
        const sb = starPositions[b];
        if (!sa || !sb) continue;
        if (sa.alt > 0 && sb.alt > 0) {
          linePts.push(sa.vec, sb.vec);
        }
      }
      if (linePts.length >= 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
        const lineMat = new THREE.LineBasicMaterial({
          color: cDef.colorHex,
          transparent: true,
          opacity: 0.72
        });
        this.constellationGroup.add(new THREE.LineSegments(lineGeo, lineMat));
      }

      let avgX = 0;
      let avgY = 0;
      let avgZ = 0;
      let visPts = 0;
      for (const sp of starPositions) {
        if (sp.alt <= 3) continue;
        const size = Math.max(0.14, Math.min(0.36, (3.8 - sp.mag) * 0.088));
        const starColor =
          sp.nameKo === '북극성'
            ? 0xffe066
            : sp.nameKo === '안타레스' || sp.nameKo === '베텔게우스' || sp.nameKo === '알데바란'
            ? 0xff8a65
            : sp.nameKo === '시리우스' || sp.nameKo === '리겔' || sp.nameKo === '스피카'
            ? 0xbae6fd
            : 0xffffff;
        const starMesh = new THREE.Mesh(
          new THREE.SphereGeometry(size, 12, 10),
          new THREE.MeshBasicMaterial({ color: starColor })
        );
        starMesh.position.copy(sp.vec);
        this.constellationGroup.add(starMesh);

        // Soft mirrored star glint on lake for bright 1st/2nd magnitude stars!
        if (sp.mag < 2.2) {
          const refDot = new THREE.Mesh(
            new THREE.SphereGeometry(size * 0.85, 8, 6),
            new THREE.MeshBasicMaterial({ color: starColor, transparent: true, opacity: 0.35 })
          );
          refDot.position.set(sp.vec.x, -sp.vec.y, sp.vec.z);
          this.constellationGroup.add(refDot);
        }

        if (sp.nameKo === '북극성') {
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.62, 24),
            new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
          );
          halo.position.copy(sp.vec);
          halo.lookAt(0, 0.8, 0);
          this.constellationGroup.add(halo);
        }

        avgX += sp.vec.x;
        avgY += sp.vec.y;
        avgZ += sp.vec.z;
        visPts += 1;
      }

      if (visPts > 0) {
        const label = makeRoundedSkyLabel(cDef.nameKo, cDef.colorHex, 28);
        label.position.set(avgX / visPts, avgY / visPts + 1.25, avgZ / visPts);
        this.constellationGroup.add(label);
      }
    }
    this.constellationGroup.visible = this.showConstellations;
  }

  /**
   * Spawns a luminous shooting star (meteor) streaking across the upper sky dome
   * with a simultaneous mirrored streak reflecting across the calm lake below!
   */
  triggerMeteor(preferredAzDeg?: number): void {
    const az = ((preferredAzDeg ?? Math.random() * 360) + (Math.random() - 0.5) * 45) * DEG;
    const alt = (28 + Math.random() * 44) * DEG;
    const R = DOME_R - 2.0;
    const start = new THREE.Vector3(
      R * Math.cos(alt) * Math.sin(az),
      R * Math.sin(alt),
      -R * Math.cos(alt) * Math.cos(az)
    );
    // Tangent downward-sideways meteor trajectory across the sky dome
    const tangent = new THREE.Vector3(
      Math.cos(az) * (Math.random() > 0.5 ? 1 : -1),
      -0.45 - Math.random() * 0.35,
      Math.sin(az) * (Math.random() > 0.5 ? 1 : -1)
    ).normalize();

    const makeTrailLine = (opacity: number): THREE.Line => {
      const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone()]);
      const mat = new THREE.LineBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      return new THREE.Line(geo, mat);
    };

    const skyLine = makeTrailLine(0.95);
    const refLine = makeTrailLine(0.45);
    this.meteorGroup.add(skyLine, refLine);

    this.meteors.push({
      skyLine,
      refLine,
      start,
      dir: tangent,
      length: 3.6 + Math.random() * 2.8,
      speed: 22 + Math.random() * 14,
      age: 0,
      maxAge: 0.72 + Math.random() * 0.45
    });
  }

  update(dt: number, elapsed: number): void {
    this.starShaderMat.uniforms.uTime.value = elapsed;
    this.refStarShaderMat.uniforms.uTime.value = elapsed;
    this.milkyShaderMat.uniforms.uTime.value = elapsed;
    this.refMilkyShaderMat.uniforms.uTime.value = elapsed;
    this.lakeWaterMat.uniforms.uTime.value = elapsed;

    // Periodic natural shooting stars!
    this.nextMeteorTimer -= dt;
    if (this.nextMeteorTimer <= 0) {
      this.triggerMeteor();
      this.nextMeteorTimer = 2.6 + Math.random() * 3.8;
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.age += dt;
      if (m.age >= m.maxAge) {
        this.meteorGroup.remove(m.skyLine, m.refLine);
        m.skyLine.geometry.dispose();
        (m.skyLine.material as THREE.Material).dispose();
        m.refLine.geometry.dispose();
        (m.refLine.material as THREE.Material).dispose();
        this.meteors.splice(i, 1);
        continue;
      }

      const headDist = m.age * m.speed;
      const tailDist = Math.max(0, headDist - m.length);
      const head = m.start.clone().addScaledVector(m.dir, headDist);
      const tail = m.start.clone().addScaledVector(m.dir, tailDist);
      m.skyLine.geometry.setFromPoints([tail, head]);
      m.refLine.geometry.setFromPoints([
        new THREE.Vector3(tail.x, -Math.max(0.2, tail.y), tail.z),
        new THREE.Vector3(head.x, -Math.max(0.2, head.y), head.z)
      ]);

      const fade = Math.sin((m.age / m.maxAge) * Math.PI);
      (m.skyLine.material as THREE.LineBasicMaterial).opacity = fade * 0.98;
      (m.refLine.material as THREE.LineBasicMaterial).opacity = fade * 0.44;
    }
  }

  dispose(): void {
    this.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
      else mat?.dispose();
    });
  }
}
