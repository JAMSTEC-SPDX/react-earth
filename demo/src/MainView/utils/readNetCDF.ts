import NetCDF4, { DataTree } from "@earthyscience/netcdf4-wasm";

import type { NetCDFMetadata, NetCDFVariable, NetCDFTimeStep } from "../types";

export type ParsedNetCDF = {
  metadata: NetCDFMetadata;
  dataset: Awaited<ReturnType<typeof NetCDF4.fromBlobLazy>>;
};

const LON_NAMES = ["lon", "longitude", "x"];
const LAT_NAMES = ["lat", "latitude", "y"];
const TIME_NAMES = ["time", "t"];

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function findDimensionName(
  dimensions: Record<string, unknown>,
  candidates: string[],
): string | undefined {
  return Object.keys(dimensions).find((name) =>
    candidates.includes(name.toLowerCase()),
  );
}

function validateCoordinate(values: number[], name: string) {
  if (values.length < 2) {
    throw new Error(`The ${name} coordinate must contain at least two values.`);
  }

  if (!values.every(Number.isFinite)) {
    throw new Error(`The ${name} coordinate contains invalid values.`);
  }

  const step = values[1] - values[0];

  if (step === 0) {
    throw new Error(`The ${name} coordinate contains duplicate values.`);
  }

  const tolerance = Math.max(1e-6, Math.abs(step) * 1e-5);

  for (let i = 1; i < values.length; i++) {
    const currentStep = values[i] - values[i - 1];

    if (Math.abs(currentStep - step) > tolerance) {
      throw new Error(
        `The ${name} coordinate is not regularly spaced. ` +
          `Irregular grids are not supported.`,
      );
    }
  }
}

function getStringAttribute(
  attributes: Record<string, unknown>,
  name: string,
): string | undefined {
  const value = attributes[name];

  return typeof value === "string" ? value : undefined;
}

/**
 * Converts common CF time units into readable dates.
 *
 * Currently supports seconds, minutes, hours and days since an origin,
 * with standard Gregorian calendars.
 */
function createTimeSteps(
  values: number[],
  units?: string,
  calendar?: string,
): NetCDFTimeStep[] {
  if (!units) {
    return values.map((value, index) => ({
      index,
      value,
      label: String(value),
    }));
  }

  const match = units.match(
    /^(seconds?|minutes?|hours?|days?)\s+since\s+(.+)$/i,
  );

  if (!match) {
    return values.map((value, index) => ({
      index,
      value,
      label: `${value} ${units}`,
    }));
  }

  const normalizedCalendar = (calendar ?? "standard").toLowerCase();

  // JavaScript Date handles Gregorian calendars, but not every CF calendar.
  const supportedCalendars = ["standard", "gregorian", "proleptic_gregorian"];

  if (!supportedCalendars.includes(normalizedCalendar)) {
    return values.map((value, index) => ({
      index,
      value,
      label: `${value} ${units}`,
    }));
  }

  const unit = match[1].toLowerCase();
  const originString = match[2].trim();

  // Normalize a CF origin such as "1800-01-01 00:00:00".
  const normalizedOrigin = originString.replace(" ", "T").replace(/Z?$/, "Z");

  const origin = new Date(normalizedOrigin);

  if (Number.isNaN(origin.getTime())) {
    return values.map((value, index) => ({
      index,
      value,
      label: `${value} ${units}`,
    }));
  }

  const unitToMilliseconds: Record<string, number> = {
    second: 1000,
    seconds: 1000,
    minute: 60 * 1000,
    minutes: 60 * 1000,
    hour: 60 * 60 * 1000,
    hours: 60 * 60 * 1000,
    day: 24 * 60 * 60 * 1000,
    days: 24 * 60 * 60 * 1000,
  };

  const factor = unitToMilliseconds[unit];

  return values.map((value, index) => {
    const date = new Date(origin.getTime() + value * factor);

    return {
      index,
      value,
      label: Number.isNaN(date.getTime())
        ? String(value)
        : date.toISOString().replace("T", " ").slice(0, 19),
    };
  });
}

function toNumberArray(array: ArrayLike<number | bigint | string>): number[] {
  return Array.from(array, (value) => Number(value));
}

// -----------------------------------------------------------------------------
// Main function
// -----------------------------------------------------------------------------

async function readNetCDF(file: File): Promise<ParsedNetCDF> {
  // Open the file lazily.
  const dataset = await NetCDF4.fromBlobLazy(file);

  // Build the dataset tree to retrieve dimensions and variables.
  const dataTree = new DataTree(dataset);
  await dataTree.buildTree();

  const tree = dataTree.tree;

  const dimensions = tree.dimensions as Record<
    string,
    { size: number; units?: string }
  >;

  // ---------------------------------------------------------------------------
  // Find coordinate dimensions
  // ---------------------------------------------------------------------------

  const lonName = findDimensionName(dimensions, LON_NAMES);
  const latName = findDimensionName(dimensions, LAT_NAMES);
  const timeName = findDimensionName(dimensions, TIME_NAMES);

  if (!lonName || !latName) {
    throw new Error("Could not identify longitude and latitude dimensions.");
  }

  // ---------------------------------------------------------------------------
  // Read coordinates
  // ---------------------------------------------------------------------------

  const lonArray = await dataset.getVariableArray(lonName);
  const latArray = await dataset.getVariableArray(latName);

  const lon = toNumberArray(lonArray);
  const lat = toNumberArray(latArray);

  validateCoordinate(lon, "longitude");
  validateCoordinate(lat, "latitude");

  // ---------------------------------------------------------------------------
  // Read time coordinate, if available
  // ---------------------------------------------------------------------------

  let time: NetCDFTimeStep[] | undefined;
  let timeUnits: string | undefined;
  let timeCalendar: string | undefined;

  if (timeName) {
    const timeArray = await dataset.getVariableArray(timeName);
    const timeValues = toNumberArray(timeArray);

    const timeInfo = await dataset.getVariableInfo(timeName);
    const timeAttributes = timeInfo.attributes ?? {};

    timeUnits =
      getStringAttribute(timeAttributes, "units") ??
      dimensions[timeName]?.units;

    timeCalendar = getStringAttribute(timeAttributes, "calendar");

    time = createTimeSteps(timeValues, timeUnits, timeCalendar);
  }

  // ---------------------------------------------------------------------------
  // Find compatible data variables
  // ---------------------------------------------------------------------------

  const variableNames = Object.keys(tree.variables);

  const variables: NetCDFVariable[] = [];

  for (const name of variableNames) {
    // Coordinate variables are not data variables.
    if (name === lonName || name === latName || name === timeName) {
      continue;
    }

    const info = await dataset.getVariableInfo(name);

    const variableDimensions = info.dimensions as string[];
    const shape = info.shape as number[];

    const isStaticVariable =
      variableDimensions.length === 2 &&
      variableDimensions[0] === latName &&
      variableDimensions[1] === lonName;

    const isTemporalVariable =
      timeName !== undefined &&
      variableDimensions.length === 3 &&
      variableDimensions[0] === timeName &&
      variableDimensions[1] === latName &&
      variableDimensions[2] === lonName;

    if (!isStaticVariable && !isTemporalVariable) {
      continue;
    }

    // Additional safety check on the variable shape.
    if (
      shape[shape.length - 2] !== lat.length ||
      shape[shape.length - 1] !== lon.length
    ) {
      continue;
    }

    const attributes = info.attributes ?? {};

    variables.push({
      name,
      dimensions: variableDimensions,
      shape,
      attributes,
      unit: getStringAttribute(attributes, "units") ?? "?",
      longName:
        getStringAttribute(attributes, "long_name") ??
        getStringAttribute(attributes, "standard_name"),
    });
  }

  if (!variables.length) {
    throw new Error("Could not identify any valid variable.");
  }

  // ---------------------------------------------------------------------------
  // Build metadata
  // ---------------------------------------------------------------------------

  const metadata: NetCDFMetadata = {
    fileName: file.name,

    dimensions: Object.entries(dimensions).map(([name, dimension]) => ({
      name,
      size: dimension.size,
    })),

    variables,

    lon,
    lat,

    time,
    timeUnits,
    timeCalendar,
  };

  return {
    metadata,
    dataset,
  };
}

export default readNetCDF;
