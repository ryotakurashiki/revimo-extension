import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        "content/booking": resolve(__dirname, "src/content/booking.ts"),
        "content/agoda": resolve(__dirname, "src/content/agoda.ts"),
        "content/trip": resolve(__dirname, "src/content/trip.ts"),
        "content/expedia": resolve(__dirname, "src/content/expedia.ts"),
        "content/google": resolve(__dirname, "src/content/google.ts"),
        "content/revimo": resolve(__dirname, "src/content/revimo.ts"),
        "background/service-worker": resolve(
          __dirname,
          "src/background/service-worker.ts"
        ),
      },
      output: {
        entryFileNames: "[name].js",
      },
    },
  },
});
