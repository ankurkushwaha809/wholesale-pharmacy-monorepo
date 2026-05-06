const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// Find the project and workspace roots
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 1. Watch all files within the monorepo
config.watchFolders = [workspaceRoot];

// 2. Let Metro know where to resolve packages from
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// 3. Ignore other projects in the monorepo to prevent cross-bundling errors
config.resolver.blockList = [
  /.*\/Frontend\/app\/.*/,
  /.*\/Frontend\/website\/.*/,
  /.*\/Frontend\/admin\/.*/,
];

// 4. Force Metro to resolve (and compile) JS and JSON from the monorepo root
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
