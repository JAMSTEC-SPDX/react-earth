import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import type { ColorScaleTheme } from "@jamstec-spdx/react-earth";
import { createPortal } from "react-dom";

import type { CustomFile, Variable, ParsedNetCDF } from "./types";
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

export const ErrorModal = ({
  error,
  onClose,
}: ModalProps & { error: "GRIB" | "netCDF" }) => (
  <Modal onClose={onClose}>
    <h2>Invalid file</h2>

    {error == "GRIB" ? (
      <>
        <p>
          The uploaded file does not follow the expected{" "}
          <a href="https://en.wikipedia.org/wiki/GRIB" target="_blank">
            GRIB
          </a>{" "}
          format. Please refer to the documentation for the correct structure.
        </p>

        <p>
          For vector variables (wind), the file must include both components of
          the vector.
        </p>
      </>
    ) : (
      <>
        <p>
          Only netCDF files with at least 1 variable and regular grid are
          accepted.
        </p>
      </>
    )}
  </Modal>
);

const VARIABLES: Variable[] = ["wind", "temperature"];

type UploadFileModalProps = ModalProps & {
  onSubmit: (customFile: CustomFile) => void;
  showErrorModal: () => void;
};

type UploadGRIBModalProps = UploadFileModalProps & {
  tmpCustomFileRef: RefObject<File | null>;
};

export const UploadGRIBModal = ({
  onClose,
  onSubmit,
  showErrorModal,
  tmpCustomFileRef,
}: UploadGRIBModalProps) => {
  const handleSelect = async (variable: Variable) => {
    try {
      const file = tmpCustomFileRef.current;
      if (!file) throw new Error("No file found.");
      const fileContent = await file.text();
      const data = JSON.parse(fileContent);

      if (!isValidRawData(data, variable)) throw new Error("Invalid file");

      const customFile: CustomFile = {
        data,
        unit: variable == "temperature" ? "°C" : "m/s",
        colorScaleTheme: variable == "temperature" ? "blue-red" : "blue-green",
      };
      onSubmit(customFile);
    } catch (e) {
      console.error(e);
      showErrorModal();
    }

    onClose();
  };

  return (
    <Modal onClose={onClose}>
      <p>What variable does this file contain?</p>

      {VARIABLES.map((variable) => (
        <button
          key={variable}
          className="action-button modal-button"
          onClick={() => handleSelect(variable)}
        >
          {variable}
        </button>
      ))}
    </Modal>
  );
};

const COLOR_SCALE_THEMES: ColorScaleTheme[] = ["blue-green", "blue-red"];

type UploadNetCDFModalProps = UploadFileModalProps & {
  parsedNetCDF: ParsedNetCDF;
};

export const UploadNetCDFModal = ({
  onClose,
  onSubmit,
  showErrorModal,
  parsedNetCDF,
}: UploadNetCDFModalProps) => {
  const [variable, setVariable] = useState<string>();
  const [colorScaleTheme, setColorScaleTheme] = useState<ColorScaleTheme>();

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
    try {
      if (!variable || !colorScaleTheme) return;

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
        unit: selectedVariable.unit,
        colorScaleTheme,
      };

      onSubmit(customFile);
    } catch (e) {
      console.error(e);
      showErrorModal();
    }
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
          {COLOR_SCALE_THEMES.map((theme) => (
            <button
              key={theme}
              className={colorScaleTheme === theme ? "selected" : ""}
              onClick={() => setColorScaleTheme(theme)}
            >
              {theme}
            </button>
          ))}
        </div>
      </div>

      <button
        className="action-button modal-button"
        disabled={
          !colorScaleTheme ||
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
