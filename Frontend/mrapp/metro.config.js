const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
// We no longer watch the workspace root to prevent CI conflicts
// const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 1. Standard resolution within the project folder
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
];

// 2. Added support for .mjs files
config.resolver.sourceExts.push('mjs');

module.exports = config;
