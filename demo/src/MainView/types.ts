import type NetCDF4 from "@earthyscience/netcdf4-wasm";
import type {
  ColorScaleTheme,
  GridParams,
  Marker,
  OverlayToolBox,
  Projection,
  Vector,
} from "@jamstec-spdx/react-earth";

export type Config = {
  projection: Projection;
  param1: FieldType | "custom_dataset";
  param2: FieldType | "custom_dataset";
  compareMode: boolean;
};

export type Unit = {
  label: string;
  precision: number;
};

export type ColorScaleBoundsInput = {
  lowerBound: string;
  upperBound: string;
};

// ******************
// * Data types     *
// ******************

export type FieldType = "wind" | "temperature" | "invalid_dataset";

/**
 * Raw gridded meteorological data derived from a GRIB dataset.
 *
 * The dataset is represented as an array of grid components. The array contains:
 * - a single element when the field is scalar (e.g. temperature),
 * - two elements when the field is a vector field (e.g. wind), corresponding
 *   to the two vector components.
 *
 * Each element describes a regular latitude–longitude grid and contains both
 * the raw values and the metadata required to reconstruct the grid geometry.
 */
export type RawData = {
  /**
   * Flattened array of grid values.
   *
   * Values are stored in row-major order and correspond to a regular
   * longitude–latitude grid described by the header. The total number
   * of elements should be `nx * ny`.
   */
  data: (number | null)[];
  header: GridParams;
}[];

type ExtendedOverlayToolB<T> = OverlayToolBox<T> & {
  type: "scalar" | "vector";
  dataType: FieldType;
  unit: string;
  getScalarForOverlay: (λ: number, φ: number) => number | null;
};

export type ExtendedOverlayToolBox =
  | (ExtendedOverlayToolB<number> & { type: "scalar" })
  | (ExtendedOverlayToolB<Vector> & { type: "vector" });

export type ExtendedMarker = Marker & { unit: string } & (
    | {
        isScalar: true;
        value: number;
      }
    | { isScalar: false; value: Vector | null }
  );

// ******************
// * Custom files   *
// ******************

export type CustomFile = {
  data: RawData;
  dataType: FieldType;
  unit: string;
  colorScaleTheme: ColorScaleTheme;
};

export type NetCDFDimension = {
  name: string;
  size: number;
};

export type NetCDFVariable = {
  name: string;
  dimensions: string[];
  shape: number[];
  attributes: Record<string, unknown>;
  unit: string;
  longName?: string;
};

export type NetCDFTimeStep = {
  index: number;
  value: number;
  label: string;
};

export type NetCDFMetadata = {
  fileName: string;
  dimensions: { name: string; size: number }[];
  variables: NetCDFVariable[];

  lon: number[];
  lat: number[];

  time?: NetCDFTimeStep[];
  timeUnits?: string;
  timeCalendar?: string;
};

export type ParsedNetCDF = {
  metadata: NetCDFMetadata;
  dataset: Awaited<ReturnType<typeof NetCDF4.fromBlobLazy>>;
};
