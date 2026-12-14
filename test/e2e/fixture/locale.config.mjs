// The temporary mode's config with the message language set once for every rule.
import config from "./file-contract.config.mjs";

export default [{ settings: { "file-contract": { locale: "ja" } } }, ...config];
