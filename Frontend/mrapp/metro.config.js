const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// Find the project and workspace roots
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 1. Watch only the project and the workspace root's node_modules
config.watchFolders = [
  projectRoot,
  path.resolve(workspaceRoot, 'node_modules'),
];

// 1.5 Ensure TS/TSX are in sourceExts (sometimes needed for monorepos)
config.resolver.sourceExts = [...config.resolver.sourceExts, 'ts', 'tsx', 'cjs'];

// 2. Let Metro know where to resolve packages from
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// 3. Ignore other projects in the monorepo explicitly
config.resolver.blockList = [
  /.*\/Frontend\/(?!mrapp).*/,
];

// 4. Force Metro to resolve (and compile) JS and JSON from the monorepo root
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
