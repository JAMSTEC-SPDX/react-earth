import type { FeatureCollection, Geometry } from "geojson";

import type { RGBAColor } from "./utils/colors";

// ***************************
// * Configuration types     *
// ***************************

export type Vector = [number, number];

export type Projection = "ortho" | "equirectangular";

export type GetColorFunc = (
  value: number,
  alpha?: number | undefined,
) => RGBAColor;

export type Marker = {
  lat: number;
  lon: number;
};

// default color scale theme
export type ColorScaleTheme = "blue-green" | "blue-red";

export type ColorScaleBounds = {
  lowerBound: number;
  upperBound: number;
};

export type CoastlinesByLOD = {
  low: FeatureCollection<Geometry>;
  high: FeatureCollection<Geometry>;
};

// ******************
// * View types     *
// ******************

export type View = { height: number; width: number };

export type ViewBounds = {
  x: number;
  y: number;
  xMax: number;
  yMax: number;
  width: number;
  height: number;
};

// ******************
// * Data types     *
// ******************

export type GridParams = {
  /** Number of grid points along the longitude and latitude axis */
  nx: number;
  ny: number;
  /** Longitude and latitude of the first grid point (degrees) */
  lon0: number;
  lat0: number;
  /** Grid spacing in the longitudinal and latitudinal direction (degrees) */
  dx: number;
  dy: number;
};

export type OverlayToolBox<T> = {
  grid: GridParams;
  overlayData: Float32Array;
  interpolate: (λ: number, φ: number) => T | null;
};

export type BilinearInterpolatedGrid<T> = {
  getValue: (i: number, j: number) => T | null;
  bilinearInterpolateFunc: (
    x: number,
    y: number,
    g00: T,
    g10: T,
    g01: T,
    g11: T,
  ) => T;
};

// ******************
// * Vector types   *
// ******************

// Vectors may represent physical flows such as winds or ocean currents

export type VectorValue = [number, number, number | null];
export type VectorField = VectorValue[][];

export type VectorInterpolate = (λ: number, φ: number) => Vector | null;

export type VectorAnimatorOptions = {
  maxIntensity?: number;
  particlesMultiplier?: number;
  vectorSpeedScale?: number;
};
