const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const getTransformOptions = config.transformer.getTransformOptions;

config.transformer.getTransformOptions = async (entries, options, getDependencies) => {
  const defaults = await getTransformOptions(entries, options, getDependencies);
  if (options.platform !== "android" || options.dev) return defaults;

  // Avoid evaluating signed-in screens while Android is opening the account picker.
  return {
    ...defaults,
    transform: { ...defaults.transform, inlineRequires: true },
  };
};

module.exports = config;
