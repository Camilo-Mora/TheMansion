import * as THREE from 'three';
import type {
  BlueprintPart3D,
  CustomObjectBlueprint,
  DimTerm,
} from '../types/partStudio';

const CUSTOM_OBJECTS_LS_KEY = 'strataplan_custom_objects_v1';

export function evalDimTerm(term: DimTerm | number | undefined, parentDim: number): number {
  if (typeof term === 'number') return term;
  if (!term) return 0;
  return (term.frac ?? 0) * parentDim + (term.offset ?? 0);
}

/**
 * Builds a multi-part Three.js Group from a parametric CustomObjectBlueprint
 * at the given (wM, dM, hM) meter dimensions, resting on y = 0.
 */
export function buildBlueprint3DGroup(
  bp: CustomObjectBlueprint,
  wM: number = bp.w,
  dM: number = bp.d,
  hM: number = bp.h
): THREE.Group {
  const g = new THREE.Group();
  for (const part of bp.parts) {
    const pw = Math.max(0.015, evalDimTerm(part.w, wM));
    const ph = Math.max(0.015, evalDimTerm(part.h, hM));
    const pd = Math.max(0.015, evalDimTerm(part.d, dM));
    const px = evalDimTerm(part.x, wM);
    const py = evalDimTerm(part.y, hM);
    const pz = evalDimTerm(part.z, dM);

    let geo: THREE.BufferGeometry;
    if (part.shape === 'cylinder') {
      geo = new THREE.CylinderGeometry(pw * 0.5, pw * 0.5, ph, 20);
    } else if (part.shape === 'sphere') {
      geo = new THREE.SphereGeometry(pw * 0.5, 16, 12);
    } else {
      geo = new THREE.BoxGeometry(pw, ph, pd);
    }

    const colorNum = parseInt(part.color.replace('#', ''), 16);
    const mat = new THREE.MeshStandardMaterial({
      color: Number.isFinite(colorNum) ? colorNum : 0xcbd5e1,
      roughness: part.roughness ?? 0.6,
      metalness: part.metalness ?? 0.1,
      transparent: (part.opacity ?? 1) < 1,
      opacity: part.opacity ?? 1,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    if (part.rx || part.ry || part.rz) {
      mesh.rotation.set(
        THREE.MathUtils.degToRad(part.rx ?? 0),
        THREE.MathUtils.degToRad(part.ry ?? 0),
        THREE.MathUtils.degToRad(part.rz ?? 0)
      );
    }
    mesh.castShadow = (part.opacity ?? 1) >= 0.85;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

export async function loadCustomBlueprints(): Promise<CustomObjectBlueprint[]> {
  try {
    const res = await fetch(
      import.meta.env.DEV
        ? '/api/custom-objects'
        : `${import.meta.env.BASE_URL}custom-objects.json`
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        localStorage.setItem(CUSTOM_OBJECTS_LS_KEY, JSON.stringify(data));
        return data as CustomObjectBlueprint[];
      }
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const raw = localStorage.getItem(CUSTOM_OBJECTS_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as CustomObjectBlueprint[];
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

export async function saveCustomBlueprints(
  list: CustomObjectBlueprint[]
): Promise<void> {
  try {
    localStorage.setItem(CUSTOM_OBJECTS_LS_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota error
  }
  if (!import.meta.env.DEV) return;
  try {
    await fetch('/api/custom-objects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(list),
    });
  } catch {
    // LocalStorage already saved
  }
}

export interface AIChatTurn {
  role: 'user' | 'model';
  text: string;
  imageDataUrl?: string;
}

export interface GeminiModelOption {
  id: string; // e.g. "gemini-3.8-flash"
  displayName: string;
  tierNote: string;
}

function modelCostRank(id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes('flash-lite')) return 0; // cheapest
  if (lower.includes('flash') && !lower.includes('thinking')) return 1;
  if (lower.includes('flash')) return 2;
  if (lower.includes('pro')) return 4;
  return 3;
}

export async function fetchAvailableGeminiModels(
  apiKey: string
): Promise<{ models: GeminiModelOption[]; recommendedId: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Enter your Gemini API key to load available models.');
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
      trimmedKey
    )}`
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to list models (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = await res.json();
  const rawList: Array<{
    name?: string;
    displayName?: string;
    supportedGenerationMethods?: string[];
  }> = Array.isArray(data?.models) ? data.models : [];

  const filtered = rawList
    .filter((m) => {
      const id = (m.name ?? '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes('generateContent')) return false;
      const lower = id.toLowerCase();
      if (!lower.includes('gemini')) return false;
      if (
        lower.includes('embedding') ||
        lower.includes('tts') ||
        lower.includes('audio') ||
        lower.includes('image') ||
        lower.includes('robotics') ||
        lower.includes('computer-use')
      ) {
        return false;
      }
      return true;
    })
    .map((m): GeminiModelOption => {
      const id = (m.name ?? '').replace(/^models\//, '');
      const rank = modelCostRank(id);
      const tierNote =
        rank === 0
          ? 'Cheapest'
          : rank <= 2
          ? 'Fast / Low Cost'
          : 'Higher Cost';
      return {
        id,
        displayName: m.displayName || id,
        tierNote,
      };
    })
    .sort((a, b) => {
      const ra = modelCostRank(a.id);
      const rb = modelCostRank(b.id);
      if (ra !== rb) return ra - rb;
      // Prefer newer version number first within same tier
      return b.id.localeCompare(a.id, undefined, { numeric: true });
    });

  const recommendedId = filtered[0]?.id ?? 'gemini-3.8-flash';
  return { models: filtered, recommendedId };
}

export interface GenerateBlueprintParams {
  apiKey: string;
  modelId?: string;
  elementType: 'object' | 'door' | 'window';
  prompt: string;
  imageDataUrl?: string;
  resizableChoice: 'auto' | 'fixed' | 'resizable';
  history: AIChatTurn[];
  currentBlueprint?: CustomObjectBlueprint | null;
}

export interface GenerateBlueprintResult {
  reply: string;
  blueprint?: CustomObjectBlueprint;
}

function buildSystemInstruction(
  elementType: 'object' | 'door' | 'window',
  resizableChoice: 'auto' | 'fixed' | 'resizable'
): string {
  const resizeRule =
    resizableChoice === 'resizable'
      ? 'The user wants this element RESIZABLE ("resizable": true). Express part positions and sizes parametrically using frac (fraction of parent w/d/h) + offset (fixed meters) so stretching width/depth/height keeps trim, countertops, and legs proportional!'
      : resizableChoice === 'fixed'
      ? 'The user wants FIXED dimensions ("resizable": false). Keep proportions locked.'
      : 'Decide if "resizable" should be true (good for modular islands, cabinets, tables, doors, windows) or false (good for sculptural chairs/fixtures), and ask the user in your reply if they would like to keep the size fixed or make Width/Length/Height adjustable before saving.';

  return `You are an expert 3D architectural CAD designer for StrataPlan Part Studio.
The user wants to create a custom ${elementType} from their description and/or uploaded reference image.
${resizeRule}

Respond ONLY with valid JSON matching this exact structure (no markdown outside JSON):
{
  "reply": "Short friendly explanation of the design, dimensions, and asking if they want dimensions fixed or adjustable before saving.",
  "blueprint": {
    "elementType": "${elementType}",
    "label": "Short Name (e.g. Quartz Waterfall Island)",
    "category": "Living" | "Bedroom" | "Kitchen" | "Bath" | "Outdoors" | "Roof" | "Custom",
    "subcategory": "Short type (e.g. Kitchen Islands, Seating, Trusses, Beams, Doors, Windows)",
    "brand": "AI Custom",
    "w": 2.4,
    "d": 1.0,
    "h": 0.92,
    "resizable": true,
    "parts": [
      {
        "shape": "box" | "cylinder" | "sphere",
        "x": { "frac": 0, "offset": 0 },
        "y": { "frac": 0.5, "offset": 0 },
        "z": { "frac": 0, "offset": 0 },
        "w": { "frac": 1, "offset": 0 },
        "h": { "frac": 1, "offset": 0 },
        "d": { "frac": 1, "offset": 0 },
        "color": "#e2e8f0",
        "rx": 0,
        "ry": 0,
        "rz": 0,
        "roughness": 0.5,
        "metalness": 0.1,
        "opacity": 1
      }
    ],
    "symbols2D": [
      {
        "shape": "rect" | "circle" | "line",
        "x": 0, "y": 0, "w": 0.96, "h": 0.96,
        "fill": "#cbd5e1", "stroke": "#e2e8f0", "opacity": 0.45
      }
    ]
  }
}

Coordinate rules:
- 3D origin is centered on X (U: -w/2..+w/2) and Z (V: -d/2..+d/2), resting on floor Y = 0..h.
- Each DimTerm computes: val = (frac ?? 0) * parentDim + (offset ?? 0).
- Example: a 5cm countertop at the top of a cabinet has y: { "frac": 1, "offset": -0.025 }, h: { "frac": 0, "offset": 0.05 }, w: { "frac": 1, "offset": 0 }, d: { "frac": 1, "offset": 0 }.
- Use 3 to 18 detailed parts so the object looks realistic and recognizable in 3D!
- Optional "rx", "ry", "rz" (degrees) rotate a part around its center—use "rz" (or "rx") to create diagonal truss web members, pitched rafters, or tension cables!
- For doors/windows, w is opening width (e.g. 0.98 or 1.8), d is wall thickness (~0.18), h is opening height (e.g. 2.1 or 1.4).
- symbols2D uses normalized coordinates in [-0.5 .. +0.5] of w x d (top-down plan view). For circles use x, y, r (fraction of min(w,d), <= 0.5). For lines use x1, y1, x2, y2.`;
}

function normalizePart(p: Partial<BlueprintPart3D>): BlueprintPart3D {
  const normTerm = (t: unknown, defFrac = 0): DimTerm => {
    if (typeof t === 'number') return { frac: 0, offset: t };
    if (t && typeof t === 'object') {
      const obj = t as DimTerm;
      return {
        frac: typeof obj.frac === 'number' ? obj.frac : 0,
        offset: typeof obj.offset === 'number' ? obj.offset : 0,
      };
    }
    return { frac: defFrac, offset: 0 };
  };
  return {
    shape:
      p.shape === 'cylinder' || p.shape === 'sphere' ? p.shape : 'box',
    x: normTerm(p.x, 0),
    y: normTerm(p.y, 0.5),
    z: normTerm(p.z, 0),
    w: normTerm(p.w, 1),
    h: normTerm(p.h, 1),
    d: normTerm(p.d, 1),
    color: typeof p.color === 'string' && p.color.startsWith('#') ? p.color : '#cbd5e1',
    rx: typeof p.rx === 'number' ? p.rx : undefined,
    ry: typeof p.ry === 'number' ? p.ry : undefined,
    rz: typeof p.rz === 'number' ? p.rz : undefined,
    roughness: typeof p.roughness === 'number' ? p.roughness : 0.6,
    metalness: typeof p.metalness === 'number' ? p.metalness : 0.1,
    opacity: typeof p.opacity === 'number' ? p.opacity : 1,
  };
}

export async function generateBlueprintWithAI(
  params: GenerateBlueprintParams
): Promise<GenerateBlueprintResult> {
  const {
    apiKey,
    modelId,
    elementType,
    prompt,
    imageDataUrl,
    resizableChoice,
    history,
    currentBlueprint,
  } = params;

  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Please enter your Gemini API key first.');
  }

  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];

  for (const turn of history.slice(-6)) {
    const turnParts: Array<{
      text?: string;
      inlineData?: { mimeType: string; data: string };
    }> = [{ text: turn.text }];
    if (turn.imageDataUrl) {
      const match = /^data:([^;]+);base64,(.+)$/.exec(turn.imageDataUrl);
      if (match) {
        turnParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      }
    }
    contents.push({ role: turn.role, parts: turnParts });
  }

  const userParts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
  }> = [
    {
      text: currentBlueprint
        ? `${prompt}\n\nCurrent blueprint to refine:\n${JSON.stringify(currentBlueprint)}`
        : prompt,
    },
  ];
  if (imageDataUrl) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(imageDataUrl);
    if (match) {
      userParts.push({ inlineData: { mimeType: match[1], data: match[2] } });
    }
  }
  contents.push({ role: 'user', parts: userParts });

  const chosenModel = (modelId || 'gemini-3.8-flash').replace(/^models\//, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    chosenModel
  )}:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(elementType, resizableChoice) }],
      },
      contents,
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = await res.json();
  const rawText: string =
    data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText) {
    throw new Error('Empty response from Gemini API.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  const rawBp = parsed.blueprint;
  if (!rawBp || !Array.isArray(rawBp.parts)) {
    return { reply: parsed.reply || rawText };
  }

  const bp: CustomObjectBlueprint = {
    id: currentBlueprint?.id ?? `ai-${Date.now().toString(36)}`,
    elementType:
      rawBp.elementType === 'door' || rawBp.elementType === 'window'
        ? rawBp.elementType
        : elementType,
    label: String(rawBp.label || 'AI Custom Object').slice(0, 42),
    category: ['Living', 'Bedroom', 'Kitchen', 'Bath', 'Outdoors', 'Custom'].includes(
      rawBp.category
    )
      ? rawBp.category
      : 'Custom',
    subcategory: String(rawBp.subcategory || 'AI Generated'),
    brand: 'AI Custom',
    w: Math.max(0.2, Math.min(10, Number(rawBp.w) || 1.2)),
    d: Math.max(0.1, Math.min(10, Number(rawBp.d) || 0.8)),
    h: Math.max(0.1, Math.min(6, Number(rawBp.h) || 0.9)),
    resizable:
      resizableChoice === 'resizable'
        ? true
        : resizableChoice === 'fixed'
        ? false
        : Boolean(rawBp.resizable),
    parts: rawBp.parts.map(normalizePart),
    symbols2D: Array.isArray(rawBp.symbols2D) ? rawBp.symbols2D : [],
    createdAt: currentBlueprint?.createdAt ?? new Date().toISOString(),
  };

  return {
    reply:
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply
        : `Generated "${bp.label}" (${Math.round(bp.w * 100)}×${Math.round(
            bp.d * 100
          )}×${Math.round(bp.h * 100)} cm).`,
    blueprint: bp,
  };
}
