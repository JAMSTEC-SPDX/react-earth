import {
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import type { ColorScaleBounds } from "@jamstec-spdx/react-earth";
import type { ColorScaleTheme } from "@jamstec-spdx/react-earth/src/types";
import { useNavigate } from "react-router-dom";

import ColorScale from "./ColorScale";
import type { Config, CustomFile, Variable, ParsedNetCDF } from "./types";
import {
  ErrorModal,
  UploadGRIBModal,
  UploadNetCDFModal,
} from "./UploadCustomFileModals";
import readNetCDF from "./utils/readNetCDF";

type MenuRowProps<T extends string> = {
  setting: string;
  selected: T;
  options: T[];
  onClick: (option: T) => void;
};

const MenuRow = <T extends string>({
  setting,
  selected: activeOption,
  options,
  onClick,
}: MenuRowProps<T>) =>
  options.length ? (
    <div className="setting-row">
      <div className="setting-label">{setting}</div>
      <div className="setting-options">
        {options.map((option) => (
          <button
            key={option}
            className={
              activeOption === option
                ? "setting-option active"
                : "setting-option"
            }
            onClick={() => onClick(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  ) : null;

type EarthMenuProps = {
  config: Config;
  validConfig: boolean;
  colorScaleTheme: ColorScaleTheme;
  colorScaleBounds: ColorScaleBounds;
  isSecondary: boolean;
  customFile?: CustomFile;
  setConfig: Dispatch<SetStateAction<Config>>;
  uploadCustomFile: (customFile: CustomFile) => void;
  updateData: (
    param: Variable | "custom_dataset",
    customFile?: CustomFile,
  ) => Promise<void>;
  updateColorScale: (newColorScaleBounds: ColorScaleBounds) => void;
};

const EarthMenu = ({
  config,
  validConfig,
  colorScaleTheme,
  colorScaleBounds,
  isSecondary = false,
  customFile,
  uploadCustomFile,
  setConfig,
  updateData,
  updateColorScale,
}: EarthMenuProps) => {
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);

  const [uploadError, setUploadError] = useState<"GRIB" | "netCDF" | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  const tmpCustomFileRef = useRef<File | null>(null);

  const [showUploadGRIBModal, setShowUploadGRIBModal] = useState(false);
  const [showUploadNetCDFModal, setShowUploadNetCDFModal] = useState(false);
  const [parsedNetCDF, setParsedNetCDF] = useState<ParsedNetCDF | null>(null);

  const isMainMenu =
    (config.projection === "ortho" && !isSecondary) ||
    (config.projection === "equirectangular" &&
      (!config.compareMode || isSecondary));

  const paramKey = useMemo(
    () => (!isSecondary ? "param1" : "param2"),
    [isSecondary],
  );

  const unit = useMemo(() => {
    const param = config[paramKey];
    if (param !== "custom_dataset")
      return param == "temperature" ? "°C" : "m/s";

    if (!customFile) throw new Error("No custom file detected");
    return customFile.unit;
  }, [paramKey, config, customFile]);

  const paramOptions = useMemo(
    () =>
      (customFile
        ? ["wind", "temperature", "custom_dataset", "invalid_dataset"]
        : ["wind", "temperature", "invalid_dataset"]) as (
        Variable | "custom_dataset"
      )[],
    [customFile],
  );

  const toggleMenu = () => {
    setOpen(!open);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    tmpCustomFileRef.current = file;

    const extension = file.name.split(".").pop()?.toLowerCase();

    switch (extension) {
      case "nc": {
        try {
          const parsed = await readNetCDF(file);
          setParsedNetCDF(parsed);
          setShowUploadNetCDFModal(true);
        } catch (error) {
          console.error("File loading error:", error);
          setUploadError("netCDF");
        }
        break;
      }

      case "json": {
        setShowUploadGRIBModal(true);
        break;
      }

      default:
        throw new Error(`Unsupported file format: .${extension}`);
    }

    // Reset input to allow selecting the same file again
    e.target.value = "";
  };

  const handleCustomFileUpload = async (customFile: CustomFile) => {
    uploadCustomFile(customFile);
    setConfig((prev) => ({ ...prev, [paramKey]: "custom_dataset" }));
    updateData("custom_dataset", customFile);
  };

  return (
    <>
      <div className={`menu-panel ${!open ? "closed" : ""}`}>
        <p className="note">
          These datasets are synthetic data created specifically for this
          demonstration.
        </p>
        <MenuRow
          setting="overlay"
          options={paramOptions}
          selected={config[paramKey]}
          onClick={(option) => {
            setConfig((prev) => ({ ...prev, [paramKey]: option }));
            updateData(option, customFile);
          }}
        />
        {config[paramKey] !== "invalid_dataset" && validConfig && (
          <ColorScale
            unit={unit}
            colorScaleTheme={colorScaleTheme}
            colorScaleBounds={colorScaleBounds}
            updateColorScale={updateColorScale}
          />
        )}
        {isMainMenu && (
          <>
            <MenuRow
              setting="projection"
              options={["ortho", "equirectangular"]}
              selected={config.projection}
              onClick={(option) => {
                setConfig((prev) => ({ ...prev, projection: option }));
              }}
            />
            <MenuRow
              setting="mode"
              options={["compare", "single"]}
              selected={config.compareMode ? "compare" : "single"}
              onClick={() => {
                setConfig((prev) => ({
                  ...prev,
                  compareMode: !prev.compareMode,
                }));
              }}
            />
          </>
        )}
        {!isSecondary && (
          <div>
            <button
              className="action-button"
              onClick={() => {
                inputRef.current?.click();
              }}
            >
              <input
                ref={inputRef}
                type="file"
                onChange={handleFileChange}
                style={{ display: "none" }}
                accept=".nc,.json"
              />
              {customFile ? "Load new custom data" : "Load custom data"}
            </button>

            <button
              className="action-button"
              onClick={() => {
                navigate("/about");
              }}
            >
              Documentation
            </button>
          </div>
        )}
      </div>

      <button
        className="menu-toggle"
        onClick={toggleMenu}
        title={"Show/hide menu"}
      >
        react-earth
      </button>

      {showUploadGRIBModal && (
        <UploadGRIBModal
          onClose={() => {
            setShowUploadGRIBModal(false);
            tmpCustomFileRef.current = null;
          }}
          onSubmit={handleCustomFileUpload}
          tmpCustomFileRef={tmpCustomFileRef}
          showErrorModal={() => {
            setUploadError("GRIB");
          }}
        />
      )}

      {showUploadNetCDFModal && parsedNetCDF && (
        <UploadNetCDFModal
          onClose={() => {
            setShowUploadNetCDFModal(false);
            setParsedNetCDF(null);
            tmpCustomFileRef.current = null;
          }}
          onSubmit={handleCustomFileUpload}
          parsedNetCDF={parsedNetCDF}
          showErrorModal={() => {
            setUploadError("netCDF");
          }}
        />
      )}

      {uploadError && (
        <ErrorModal error={uploadError} onClose={() => setUploadError(null)} />
      )}
    </>
  );
};

export default EarthMenu;
