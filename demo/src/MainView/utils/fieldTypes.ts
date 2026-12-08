import {
  getSegmentedColorScaleFunction,
  type ColorScaleTheme,
  type ColorScaleBounds,
  type ColorSegment,
  type RGBAColor,
} from "@jamstec-spdx/react-earth";

import type { FieldType, Unit } from "../types";
import { linearInterpolate } from "./maths";

export function isScalar(fieldType: FieldType) {
  switch (fieldType) {
    case "wind":
      return false;
    case "temperature":
      return true;
    default:
      throw new Error(`Field type ${fieldType} not handled`);
  }
}

export function getColorScale(
  colorScaleTheme: ColorScaleTheme,
  colorScaleBounds: ColorScaleBounds,
): (value: number) => RGBAColor {
  let colorSegments: ColorSegment[];
  switch (colorScaleTheme) {
    case "blue-green": {
      colorSegments = getWindColorScale(colorScaleBounds);
      break;
    }
    case "blue-red": {
      colorSegments = getTemperatureColorScale(colorScaleBounds);
      break;
    }
    default:
      throw new Error(`Theme ${colorScaleTheme} not handled`);
  }

  return getSegmentedColorScaleFunction(colorSegments);
}

export function getUnit(unit: string): Unit {
  switch (unit) {
    case "m/s":
      return {
        label: "m/s",
        precision: 2,
      };
    case "degC":
    case "°C":
      return {
        label: "°C",
        precision: 1,
      };
    default:
      return {
        label: unit,
        precision: 1,
      };
  }
}

// **************
// * blue-green *
// **************

// blue -> green -> yellow -> pink

const getWindColorScale = ({
  lowerBound,
  upperBound,
}: ColorScaleBounds): ColorSegment[] => [
  { bound: lowerBound, color: [0, 0, 255] },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.1),
    color: [0, 102, 255],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.5),
    color: [102, 255, 0],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.75),
    color: [255, 255, 102],
  },
  { bound: upperBound, color: [255, 204, 255] },
];

// ***************
// * blue-red *
// ***************

// white -> cyan blue -> electric blue -> black -> red -> yellow -> white

const getTemperatureColorScale = ({
  lowerBound,
  upperBound,
}: ColorScaleBounds): ColorSegment[] => [
  { bound: lowerBound, color: [255, 255, 255] },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.3),
    color: [86, 253, 255],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.4),
    color: [87, 56, 255],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.5),
    color: [0, 0, 0],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.6),
    color: [232, 28, 36],
  },
  {
    bound: linearInterpolate(lowerBound, upperBound, 0.7),
    color: [246, 248, 50],
  },
  { bound: upperBound, color: [255, 255, 255] },
];
