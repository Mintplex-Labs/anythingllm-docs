const withNextra = require("nextra")({
  theme: "nextra-theme-docs",
  themeConfig: "./theme.config.tsx",
});

module.exports = withNextra({
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });

    return config;
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "webassets.anythingllm.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/anythingllm-cloud/502",
        destination: "/cloud/error-502",
        permanent: true,
      },
      {
        source: "/features/branding",
        destination: "/features/customization",
        permanent: true,
      },
      {
        source: "/llm-not-using-my-docs",
        destination: "/chatting-with-documents/rag-in-anythingllm",
        permanent: true,
      },
      {
        source: "/setup/vector-database-configuration/cloud/chromacloud",
        destination: "/setup/vector-database-configuration/overview",
        permanent: true,
      },
      {
        source: "/agent/usage/rag-search",
        destination: "/agent/usage/context-search",
        permanent: true,
      },
    ];
  },
});
