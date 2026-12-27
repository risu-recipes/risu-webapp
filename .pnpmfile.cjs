// better-auth's optional test/build peers would ship in the production image; the API uses none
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
