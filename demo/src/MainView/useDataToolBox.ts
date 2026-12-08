import {
  useState,
  useMemo,
  useRef,
  useCallback,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  bilinearInterpolateScalar,
  bilinearInterpolateVector,
  getScalarValue,
  getVectorValue,
  interpolateField,
  type ColorScaleTheme,
  type ColorScaleBounds,
  type GetColorFunc,
  type VectorInterpolate,
} from "@jamstec-spdx/react-earth";

import type {
  CustomFile,
  ExtendedOverlayToolBox,
  FieldType,
  RawData,
} from "./types";
import { getColorScale } from "./utils/fieldTypes";
import { isValue, magnitude } from "./utils/maths";

function interpolateVectorField(json: RawData) {
  const grid = json[0].header;

  if (json.length < 2) throw new Error("Vector data should have 2 components");

  const uData = json[0].data;
  const vData = json[1].data;
  const size = uData.length;
  const data = new Float32Array(size * 2);

  for (let i = 0; i < size; i++) {
    data[i] = uData[i] ?? NaN;
    data[size + i] = vData[i] ?? NaN;
  }

  return interpolateField(grid, {
    getValue: getVectorValue(data, grid),
    bilinearInterpolateFunc: bilinearInterpolateVector,
  });
}

// **************************
// * parseRawData           *
// **************************

function parseRawData(json: RawData, unit: string): ExtendedOverlayToolBox {
  const grid = json[0].header;

  if (json.length == 1) {
    const data = Float32Array.from(json[0].data, (value) =>
      value === null ? NaN : value,
    );
    const interpolate = interpolateField(grid, {
      getValue: getScalarValue(data, grid),
      bilinearInterpolateFunc: bilinearInterpolateScalar,
    });

    return {
      type: "scalar",
      grid,
      unit,
      overlayData: data,
      getScalarForOverlay: (λ: number, φ: number) => interpolate(λ, φ),
      interpolate,
    };
  }

  if (json.length == 0) throw new Error("Empty data");
  if (json.length < 2) throw new Error("Vector data should have 2 components");

  const uData = json[0].data;
  const vData = json[1].data;
  const overlayData = new Float32Array(uData.length);

  for (let i = 0; i < uData.length; i++) {
    const u = uData[i];
    const v = vData[i];

    overlayData[i] =
      u && v && !Number.isNaN(u) && !Number.isNaN(v)
        ? Math.sqrt(u * u + v * v)
        : NaN;
  }

  const interpolate = interpolateVectorField(json);

  return {
    type: "vector",
    grid,
    unit,
    overlayData,
    getScalarForOverlay: (λ: number, φ: number) => {
      const value = interpolate(λ, φ);
      return isValue(value) ? magnitude(value) : null;
    },
    interpolate,
  };
}

// **************************
// * useDataToolBox         *
// **************************

export default function useDataToolBox(
  setColorScaleTheme: Dispatch<SetStateAction<ColorScaleTheme>>,
  setColorScaleBounds: Dispatch<SetStateAction<ColorScaleBounds>>,
  setGetColor: Dispatch<SetStateAction<GetColorFunc>>,
) {
  const overlayToolBoxRef = useRef<ExtendedOverlayToolBox | null>(null);
  const [overlayVersion, setOverlayVersion] = useState(0);

  const [streamVersion, setStreamVersion] = useState(0);
  const streamInterpolateRef = useRef<VectorInterpolate | null>(null);

  const [error, setError] = useState(false);

  const updateData = useCallback(
    async (param: FieldType | "custom_dataset", customFile?: CustomFile) => {
      let overlayData: ExtendedOverlayToolBox | null = null;
      let colorScaleTheme: ColorScaleTheme = "blue-green";
      let colorScaleBounds: ColorScaleBounds = {
        lowerBound: 0,
        upperBound: 10,
      };

      if (param === "custom_dataset") {
        if (customFile) {
          overlayData = parseRawData(customFile.data, customFile.unit);
          colorScaleTheme = customFile.colorScaleTheme;
        }
      } else {
        try {
          const filename = `${import.meta.env.BASE_URL}data/${param}_data.json`;
          const res = await fetch(filename);

          if (!res.ok) throw new Error(`Failed to load file: ${filename}`);
          const rawData = await res.json();

          const unit = param == "temperature" ? "°C" : "m/s";

          colorScaleTheme = param == "temperature" ? "blue-red" : "blue-green";
          colorScaleBounds =
            param == "temperature"
              ? { lowerBound: -5, upperBound: 5 }
              : { lowerBound: 0, upperBound: 3 };

          overlayData = parseRawData(rawData, unit);
        } catch (e) {
          console.error(e);
        }
      }

      overlayToolBoxRef.current = overlayData;

      streamInterpolateRef.current =
        overlayData?.type == "vector"
          ? (overlayData.interpolate as VectorInterpolate)
          : null;

      setColorScaleTheme(colorScaleTheme);
      setColorScaleBounds(colorScaleBounds);
      setGetColor(() => getColorScale(colorScaleTheme, colorScaleBounds));

      setError(overlayData === null);

      setOverlayVersion((prev) => prev + 1);
      setStreamVersion((prev) => prev + 1);
    },
    [setColorScaleTheme, setColorScaleBounds, setGetColor],
  );

  return useMemo(
    () => ({
      updateData,
      overlayVersion,
      overlayToolBoxRef,

      streamVersion,
      streamInterpolateRef,

      error,
    }),
    [updateData, overlayVersion, streamVersion, error],
  );
}
