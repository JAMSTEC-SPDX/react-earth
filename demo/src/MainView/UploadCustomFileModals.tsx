import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { createPortal } from "react-dom";

import type { CustomFile, FieldType, ParsedNetCDF } from "./types";
import { readNetCDFVariable } from "./utils/readNetCDFVariable";
import { isValidRawData } from "./utils/utils";

type ModalProps = {
  onClose: () => void;
  className?: string;
};

const Modal = ({
  onClose,
  className,
  children,
}: ModalProps & {
  children: ReactNode;
}) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-button" onClick={onClose}>
          ×
        </button>

        <div className={className}>{children}</div>
      </div>
    </div>,
    document.body,
  );
};

export const ErrorModal = ({ onClose }: ModalProps) => (
  <Modal onClose={onClose}>
    <h2>Invalid file</h2>

    <p>
      The uploaded file does not follow the expected{" "}
      <a href="https://en.wikipedia.org/wiki/GRIB" target="_blank">
        GRIB
      </a>{" "}
      format. Please refer to the documentation for the correct structure.
    </p>

    <p>
      For vector variables (wind), the file must include both components of the
      vector.
    </p>
  </Modal>
);

const FIELD_TYPES: FieldType[] = ["wind", "temperature"];

type UploadFileModalProps = ModalProps & {
  onSubmit: (customFile: CustomFile) => void;
};

type UploadGRIBModalProps = UploadFileModalProps & {
  tmpCustomFileRef: RefObject<File | null>;
};

export const UploadGRIBModal = ({
  onClose,
  onSubmit,
  tmpCustomFileRef,
}: UploadGRIBModalProps) => {
  const handleSelect = async (fieldType: FieldType) => {
    const file = tmpCustomFileRef.current;
    if (!file) throw new Error("No file found.");
    const fileContent = await file.text();
    const data = JSON.parse(fileContent);

    if (!isValidRawData(data, fieldType)) throw new Error("Invalid file");

    const customFile: CustomFile = {
      data,
      dataType: fieldType,
      unit: fieldType == "temperature" ? "°C" : "m/s",
      colorScaleTheme: fieldType == "temperature" ? "blue-red" : "blue-green",
    };
    onSubmit(customFile);

    onClose();
  };

  return (
    <Modal onClose={onClose}>
      <p>What variable does this file contain?</p>

      {FIELD_TYPES.map((fieldType) => (
        <button
          key={fieldType}
          className="action-button modal-button"
          onClick={() => handleSelect(fieldType)}
        >
          {fieldType}
        </button>
      ))}
    </Modal>
  );
};

type UploadNetCDFModalProps = UploadFileModalProps & {
  parsedNetCDF: ParsedNetCDF;
};

export const UploadNetCDFModal = ({
  onClose,
  onSubmit,
  parsedNetCDF,
}: UploadNetCDFModalProps) => {
  const [variable, setVariable] = useState<string>();
  const [colorScale, setColorScale] = useState<FieldType>();

  const [year, setYear] = useState<number>();
  const [month, setMonth] = useState<number>();

  const timeSteps = useMemo(
    () => parsedNetCDF.metadata.time ?? [],
    [parsedNetCDF.metadata.time],
  );

  const availableYears = useMemo(
    () =>
      [
        ...new Set(timeSteps.map((time) => Number(time.label.slice(0, 4)))),
      ].sort((a, b) => a - b),
    [timeSteps],
  );

  const availableMonths = useMemo(
    () =>
      [
        ...new Set(
          timeSteps
            .filter((time) => Number(time.label.slice(0, 4)) === year)
            .map((time) => Number(time.label.slice(5, 7))),
        ),
      ].sort((a, b) => a - b),
    [timeSteps, year],
  );

  const hasTimeDimension = useMemo(() => {
    const selectedVariable = parsedNetCDF.metadata.variables.find(
      (v) => v.name === variable,
    );
    return selectedVariable?.dimensions.includes("time") ?? false;
  }, [parsedNetCDF, variable]);

  const handleSelect = async () => {
    if (!variable || !colorScale) return;

    const selectedTimeStep = timeSteps.find(
      (time) =>
        Number(time.label.slice(0, 4)) === year &&
        Number(time.label.slice(5, 7)) === month,
    );

    const rawData = await readNetCDFVariable(
      parsedNetCDF,
      variable,
      selectedTimeStep?.index,
    );

    const selectedVariable = parsedNetCDF.metadata.variables.find(
      (v) => v.name === variable,
    );

    if (!selectedVariable)
      throw new Error("No corresponding variable found in the netCDF file.");

    const customFile: CustomFile = {
      data: rawData,
      dataType: colorScale,
      unit: selectedVariable.unit,
      colorScaleTheme: colorScale == "temperature" ? "blue-red" : "blue-green",
    };

    onSubmit(customFile);
    onClose();
  };

  return (
    <Modal onClose={onClose} className="upload-custom-file-modal">
      <div>
        <p>Which variable should be used?</p>

        <div className="row-container">
          {parsedNetCDF.metadata.variables.map((v) => (
            <button
              key={v.name}
              className={variable === v.name ? "selected" : ""}
              onClick={() => {
                setVariable(v.name);
              }}
            >
              {v.name}
            </button>
          ))}
        </div>
      </div>
      {hasTimeDimension && (
        <div>
          <p>Which time step should be used?</p>
          <div className="row-container">
            <select
              value={year ?? ""}
              onChange={(e) => {
                const newYear = Number(e.target.value);
                setYear(newYear);

                const firstMonth = [
                  ...new Set(
                    timeSteps
                      .filter(
                        (time) => Number(time.label.slice(0, 4)) === newYear,
                      )
                      .map((time) => Number(time.label.slice(5, 7))),
                  ),
                ].sort((a, b) => a - b)[0];

                setMonth(firstMonth);
              }}
            >
              <option value="" disabled>
                Select year
              </option>

              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={month ?? ""}
              onChange={(e) => setMonth(Number(e.target.value))}
              disabled={year === undefined}
            >
              <option value="" disabled>
                Select month
              </option>

              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1).toLocaleString("en", {
                    month: "long",
                  })}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div>
        <p>What color scale should be used?</p>

        <div className="row-container">
          {FIELD_TYPES.map((fieldType) => (
            <button
              key={fieldType}
              className={colorScale === fieldType ? "selected" : ""}
              onClick={() => setColorScale(fieldType)}
            >
              {fieldType}
            </button>
          ))}
        </div>
      </div>

      <button
        className="action-button modal-button"
        disabled={
          !colorScale ||
          !variable ||
          (hasTimeDimension && (year === undefined || month == undefined))
        }
        onClick={handleSelect}
      >
        Load data
      </button>
    </Modal>
  );
};
