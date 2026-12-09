export type MountainPresetId =
  | 'buitrera'
  | 'alpine-ridge'
  | 'sheer-cliff'
  | 'twin-saddle'
  | 'terraced-peak';

export type DisplayMode = 'solid' | 'xray' | 'maquette';

export type CameraPreset = 'isometric' | 'top' | 'front' | 'side';

export type ViewLockMode = 'free' | 'top' | 'front' | 'right';

export interface HeightfieldData {
  cols: number;
  rows: number;
  width: number;  // meters along X
  depth: number;  // meters along Z
  minElev: number; // local 3D Y min (meters)
  maxElev: number; // local 3D Y max (meters)
  elevOffset: number; // real-world ASL offset added to local Y (meters)
  baseY: number;  // bottom of the solid rock block (meters)
  heights: Float32Array;
}

export interface SunSettings {
  azimuth: number;  // degrees 0..360
  altitude: number; // degrees 5..85
}

export interface SectionCutSettings {
  enabled: boolean;
  xOffset: number; // meters from center (-width/2 .. +width/2)
}
