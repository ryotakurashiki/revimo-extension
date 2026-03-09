const REVIMO_ENV = "dev" as const;

const REVIMO_URLS = {
  dev: "http://localhost:3000/generate",
  production: "https://revimo.vercel.app/generate",
} as const;

export const REVIMO_URL = REVIMO_URLS[REVIMO_ENV];
