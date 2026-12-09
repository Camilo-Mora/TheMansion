import * as THREE from 'three';
import type { DisplayMode, HeightfieldData } from '../types/terrain';

function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * c,
    a[1] + (b[1] - a[1]) * c,
    a[2] + (b[2] - a[2]) * c,
  ];
}

// Palette matching the architectural mountain model aesthetic
const COL_MEADOW: [number, number, number] = [0.43, 0.5, 0.39];
const COL_ROCK_MID: [number, number, number] = [0.34, 0.37, 0.41];
const COL_ROCK_DARK: [number, number, number] = [0.24, 0.27, 0.31];
const COL_PEAK_SNOW: [number, number, number] = [0.85, 0.87, 0.89];

const COL_STRATA_TOP: [number, number, number] = [0.32, 0.31, 0.27];
const COL_STRATA_MID: [number, number, number] = [0.23, 0.24, 0.26];
const COL_STRATA_DEEP: [number, number, number] = [0.16, 0.17, 0.19];

function computeTerrainColor(
  y: number,
  slopeY: number, // normal.y (1 = flat, 0 = vertical)
  minElev: number,
  maxElev: number
): [number, number, number] {
  const elevRange = Math.max(1, maxElev - minElev);
  const tElev = (y - minElev) / elevRange;
  const steepness = 1 - Math.max(0, Math.min(1, slopeY));

  // Base meadow-to-rock transition driven by elevation and slope
  const rockMix = Math.max(
    0,
    Math.min(1, (tElev - 0.18) * 1.6 + steepness * 1.35)
  );
  let col = lerpColor(COL_MEADOW, COL_ROCK_MID, rockMix);

  // Darken very steep faces
  if (steepness > 0.25) {
    col = lerpColor(col, COL_ROCK_DARK, (steepness - 0.25) * 1.1);
  }

  // Snow / limestone ridge cap on gentler high-elevation crests
  const snowMask =
    Math.max(0, (tElev - 0.68) / 0.32) * Math.max(0, 1 - steepness * 1.75);
  if (snowMask > 0) {
    col = lerpColor(col, COL_PEAK_SNOW, Math.min(1, snowMask * 1.4));
  }

  return col;
}

function computeStrataColor(y: number, topY: number, baseY: number): [number, number, number] {
  const depthFromSurface = Math.max(0, topY - y);
  const totalHeight = Math.max(1, topY - baseY);
  const t = depthFromSurface / totalHeight;

  // Subtle geological banding
  const band = Math.sin(y * 1.8) * 0.025;
  let col: [number, number, number];
  if (depthFromSurface < 1.2) {
    col = lerpColor(COL_STRATA_TOP, COL_STRATA_MID, depthFromSurface / 1.2);
  } else {
    col = lerpColor(COL_STRATA_MID, COL_STRATA_DEEP, Math.min(1, t * 1.2));
  }
  return [
    Math.max(0, Math.min(1, col[0] + band)),
    Math.max(0, Math.min(1, col[1] + band)),
    Math.max(0, Math.min(1, col[2] + band)),
  ];
}

/**
 * Builds a watertight 3D mountain solid:
 * - Top terrain grid (smooth normals, elevation/slope vertex colors)
 * - 4 geological cross-section skirt walls (flat normals, strata colors)
 * - Bottom closing slab at baseY
 */
export function buildMountainSolidGeometry(hf: HeightfieldData): THREE.BufferGeometry {
  const { cols, rows, width, depth, heights, minElev, maxElev, baseY } = hf;
  const dx = width / (cols - 1);
  const dz = depth / (rows - 1);

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // 1. Top terrain grid
  const topNormals = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const x = (c / (cols - 1) - 0.5) * width;
      const z = (r / (rows - 1) - 0.5) * depth;
      const y = heights[idx];

      // Central difference normal
      const cL = Math.max(0, c - 1);
      const cR = Math.min(cols - 1, c + 1);
      const rU = Math.max(0, r - 1);
      const rD = Math.min(rows - 1, r + 1);

      const hL = heights[r * cols + cL];
      const hR = heights[r * cols + cR];
      const hU = heights[rU * cols + c];
      const hD = heights[rD * cols + c];

      const nx = (hL - hR) / ((cR - cL) * dx);
      const ny = 1.0;
      const nz = (hU - hD) / ((rD - rU) * dz);
      const len = Math.hypot(nx, ny, nz) || 1;
      const unx = nx / len;
      const uny = ny / len;
      const unz = nz / len;

      topNormals[idx * 3] = unx;
      topNormals[idx * 3 + 1] = uny;
      topNormals[idx * 3 + 2] = unz;

      positions.push(x, y, z);
      normals.push(unx, uny, unz);

      const col = computeTerrainColor(y, uny, minElev, maxElev);
      colors.push(col[0], col[1], col[2]);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  // Helper to add a flat-shaded skirt strip along a boundary
  const addSkirtStrip = (
    edgePoints: Array<{ x: number; y: number; z: number }>,
    normal: [number, number, number],
    flipWinding: boolean
  ) => {
    const startVertex = positions.length / 3;
    for (let i = 0; i < edgePoints.length; i++) {
      const p = edgePoints[i];
      const cTop = computeStrataColor(p.y, p.y, baseY);
      const cBot = computeStrataColor(baseY, p.y, baseY);

      // Top vertex
      positions.push(p.x, p.y, p.z);
      normals.push(normal[0], normal[1], normal[2]);
      colors.push(cTop[0], cTop[1], cTop[2]);

      // Bottom vertex
      positions.push(p.x, baseY, p.z);
      normals.push(normal[0], normal[1], normal[2]);
      colors.push(cBot[0], cBot[1], cBot[2]);
    }

    for (let i = 0; i < edgePoints.length - 1; i++) {
      const t0 = startVertex + i * 2;
      const b0 = t0 + 1;
      const t1 = t0 + 2;
      const b1 = t0 + 3;
      if (flipWinding) {
        indices.push(t0, t1, b0);
        indices.push(t1, b1, b0);
      } else {
        indices.push(t0, b0, t1);
        indices.push(t1, b0, b1);
      }
    }
  };

  // 2. Four geological skirt walls
  // North edge (r = 0, z = -depth/2, normal = 0, 0, -1)
  const northEdge: Array<{ x: number; y: number; z: number }> = [];
  for (let c = 0; c < cols; c++) {
    northEdge.push({
      x: (c / (cols - 1) - 0.5) * width,
      y: heights[c],
      z: -depth / 2,
    });
  }
  addSkirtStrip(northEdge, [0, 0, -1], true);

  // South edge (r = rows-1, z = +depth/2, normal = 0, 0, +1)
  const southEdge: Array<{ x: number; y: number; z: number }> = [];
  for (let c = 0; c < cols; c++) {
    southEdge.push({
      x: (c / (cols - 1) - 0.5) * width,
      y: heights[(rows - 1) * cols + c],
      z: depth / 2,
    });
  }
  addSkirtStrip(southEdge, [0, 0, 1], false);

  // West edge (c = 0, x = -width/2, normal = -1, 0, 0)
  const westEdge: Array<{ x: number; y: number; z: number }> = [];
  for (let r = 0; r < rows; r++) {
    westEdge.push({
      x: -width / 2,
      y: heights[r * cols],
      z: (r / (rows - 1) - 0.5) * depth,
    });
  }
  addSkirtStrip(westEdge, [-1, 0, 0], false);

  // East edge (c = cols-1, x = +width/2, normal = +1, 0, 0)
  const eastEdge: Array<{ x: number; y: number; z: number }> = [];
  for (let r = 0; r < rows; r++) {
    eastEdge.push({
      x: width / 2,
      y: heights[r * cols + (cols - 1)],
      z: (r / (rows - 1) - 0.5) * depth,
    });
  }
  addSkirtStrip(eastEdge, [1, 0, 0], true);

  // 3. Bottom closing slab (normal = 0, -1, 0)
  const botStart = positions.length / 3;
  const hw = width / 2;
  const hd = depth / 2;
  const botCorners: Array<[number, number, number]> = [
    [-hw, baseY, -hd],
    [hw, baseY, -hd],
    [hw, baseY, hd],
    [-hw, baseY, hd],
  ];
  for (const [bx, by, bz] of botCorners) {
    positions.push(bx, by, bz);
    normals.push(0, -1, 0);
    colors.push(COL_STRATA_DEEP[0], COL_STRATA_DEEP[1], COL_STRATA_DEEP[2]);
  }
  indices.push(botStart, botStart + 1, botStart + 2);
  indices.push(botStart, botStart + 2, botStart + 3);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeBoundingSphere();

  return geom;
}

export interface ContourShaderUniforms {
  uShowContours: { value: number };
  uContourOpacity: { value: number };
  uIsMaquette: { value: number };
}

/**
 * Creates the mountain material with custom onBeforeCompile 1m / 4m contour-line shader
 * and support for Solid Rock, X-Ray Embed, and Maquette display modes.
 */
export function createMountainMaterial(
  mode: DisplayMode,
  showContours: boolean,
  clipPlane: THREE.Plane | null
): {
  material: THREE.MeshStandardMaterial;
  uniforms: ContourShaderUniforms;
} {
  const uniforms: ContourShaderUniforms = {
    uShowContours: { value: showContours ? 1.0 : 0.0 },
    uContourOpacity: { value: mode === 'maquette' ? 0.38 : 0.62 },
    uIsMaquette: { value: mode === 'maquette' ? 1.0 : 0.0 },
  };

  const material = new THREE.MeshStandardMaterial({
    vertexColors: mode !== 'maquette',
    color: mode === 'maquette' ? new THREE.Color(0xe6e1d6) : new THREE.Color(0xffffff),
    roughness: mode === 'maquette' ? 0.92 : 0.86,
    metalness: 0.04,
    transparent: mode === 'xray',
    opacity: mode === 'xray' ? 0.36 : 1.0,
    depthWrite: mode !== 'xray',
    side: THREE.DoubleSide,
    clippingPlanes: clipPlane ? [clipPlane] : [],
    clipShadows: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShowContours = uniforms.uShowContours;
    shader.uniforms.uContourOpacity = uniforms.uContourOpacity;
    shader.uniforms.uIsMaquette = uniforms.uIsMaquette;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 strataWorldPos = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = strataWorldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uShowContours;
        uniform float uContourOpacity;
        uniform float uIsMaquette;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
        if (uShowContours > 0.5 && vWorldNormal.y > 0.15) {
          float y = vWorldPos.y;
          float dy = max(fwidth(y), 0.0005);

          // 1m minor contours
          float minorDist = abs(fract(y + 0.5) - 0.5) / dy;
          float minorLine = 1.0 - smoothstep(0.45, 1.35, minorDist);

          // 4m major contours
          float majorVal = y / 4.0;
          float dMajor = max(fwidth(majorVal), 0.0002);
          float majorDist = abs(fract(majorVal + 0.5) - 0.5) / dMajor;
          float majorLine = 1.0 - smoothstep(0.6, 1.6, majorDist);

          vec3 contourCol = uIsMaquette > 0.5
            ? vec3(0.32, 0.30, 0.27)
            : vec3(0.95, 0.96, 0.94);

          float alpha = max(minorLine * 0.28, majorLine * 0.85) * uContourOpacity;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, contourCol, alpha);
        }
        #include <dithering_fragment>`
      );
  };

  material.customProgramCacheKey = () => `strata-mountain-${mode}`;

  return { material, uniforms };
}
