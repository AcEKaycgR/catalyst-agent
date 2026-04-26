/** @type {import('next').NextConfig} */
const nextConfig = {
  // @getkrafter/resume-toolkit is ESM-only — handled via dynamic import() at runtime
  // resumix and pdf-parse need native Node modules — keep them external
  experimental: {
    serverComponentsExternalPackages: ["resumix", "pdf-parse", "groq-sdk"],
  },
};

module.exports = nextConfig;
