import type { PluginDefinition } from './api';
import { developerTools } from './bundled/developer-tools';

// Only reviewed, statically bundled code is executable. No remote code loader.
export const bundledPlugins: readonly PluginDefinition[] = [developerTools];
export const pluginManifests = bundledPlugins.map((plugin) => plugin.manifest);
