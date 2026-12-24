// better-auth names test and build tools as optional peers. pnpm would link the workspace's own copies to it, and the
// production image would ship them (vitest, vite, esbuild, drizzle-kit); the API uses none of them at runtime
const unusedPeers = ["vitest", "drizzle-kit", "react", "react-dom"];

module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name !== "better-auth" && !pkg.name?.startsWith("@better-auth/")) {
        return pkg;
      }
      for (const peer of unusedPeers) {
        if (pkg.peerDependenciesMeta?.[peer]?.optional) {
          delete pkg.peerDependencies[peer];
          delete pkg.peerDependenciesMeta[peer];
        }
      }
      return pkg;
    },
  },
};
