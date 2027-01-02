export function boundSession(cwd, modPath) {
  return {
    cwd,
    sessionManager: {
      getEntries: () =>
        modPath
          ? [{ type: "custom", customType: "mod", data: { modPath } }]
          : [],
    },
  };
}
