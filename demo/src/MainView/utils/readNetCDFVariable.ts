import type { GridParams } from "@jamstec-spdx/react-earth";

import type { ParsedNetCDF, RawData } from "../types";

export async function readNetCDFVariable(
  parsed: ParsedNetCDF,
  variableName: string,
  timeIndex?: number,
): Promise<RawData> {
  const { dataset, metadata } = parsed;

  // Find variable metadata
  const variable = metadata.variables.find((v) => v.name === variableName);

  if (!variable) {
    throw new Error(`Variable "${variableName}" not found.`);
  }

  const hasTimeDimension = variable.dimensions.includes("time");

  if (hasTimeDimension && timeIndex === undefined) {
    throw new Error(`Variable "${variableName}" requires a time index.`);
  }

  // Determine the slice to read
  const start = hasTimeDimension ? [timeIndex!, 0, 0] : [0, 0];

  const count = hasTimeDimension
    ? [1, metadata.lat.length, metadata.lon.length]
    : [metadata.lat.length, metadata.lon.length];

  // Read only the requested timestep
  const values = await dataset.getSlicedVariableArray(
    variableName,
    start,
    count,
  );

  // Extract missing values
  const fillValue = variable.attributes["_FillValue"];
  const missingValue = variable.attributes["missing_value"];

  const missingValues = [fillValue, missingValue]
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value): value is number => typeof value === "number");

  // Convert values to numbers and replace missing values with null
  const numericValues = Array.from(values as ArrayLike<number | bigint>);
  const convertedData = numericValues.map((value) => {
    const numberValue = Number(value);

    if (!Number.isFinite(numberValue) || missingValues.includes(numberValue)) {
      return null;
    }

    return numberValue;
  });

  // Check latitude ordering
  const nx = metadata.lon.length;
  const ny = metadata.lat.length;

  const latAscending = metadata.lat[1] > metadata.lat[0];

  // Reverse latitude axis only if necessary
  const data = latAscending
    ? Array.from({ length: ny }, (_, row) => {
        const sourceRow = ny - 1 - row;
        return convertedData.slice(sourceRow * nx, (sourceRow + 1) * nx);
      }).flat()
    : convertedData;

  // Build grid header
  const header: GridParams = {
    nx,
    ny,
    lon0: metadata.lon[0],
    lat0: metadata.lat[ny - 1],
    dx: metadata.lon[1] - metadata.lon[0],
    dy: Math.abs(
      latAscending
        ? metadata.lat[ny - 2] - metadata.lat[ny - 1]
        : metadata.lat[1] - metadata.lat[0],
    ),
  };

  return [
    {
      data,
      header,
    },
  ];
}
