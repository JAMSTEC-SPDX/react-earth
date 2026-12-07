import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "/react-earth/",
  define: {
    // The netcdf4-wasm package relies on a Next.js environment variable to locate
    // its WASM binary. Since this project uses Vite, we define it explicitly
    // to ensure the binary is loaded from the correct base path.
    "process.env.NEXT_PUBLIC_BASE_PATH": JSON.stringify("/react-earth"),
  },
  resolve: {
    tsconfigPaths: true,
  },
});
