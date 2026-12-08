import Earth from "./Earth";

// useful helper for creating a color scale
export {
  getSegmentedColorScaleFunction,
  type ColorSegment,
  type RGBAColor,
} from "./utils/colors";

export { default as GlobeController } from "./GlobeController";

export type {
  CoastlinesByLOD,
  ColorScaleTheme,
  ColorScaleBounds,
  GetColorFunc,
  GridParams,
  Marker,
  OverlayToolBox,
  Projection,
  Vector,
  VectorAnimatorOptions,
  VectorInterpolate,
  View,
} from "./types";

// useful helpers for formatting raw data into the format expected by this library
export {
  default as interpolateField,
  bilinearInterpolateScalar,
  bilinearInterpolateVector,
  getScalarValue,
  getVectorValue,
} from "./interpolateField";

export default Earth;
