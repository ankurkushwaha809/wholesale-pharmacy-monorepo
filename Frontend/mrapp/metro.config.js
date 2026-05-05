const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// 1. Find the project and workspace root
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 2. Watch the root node_modules for hoisted packages
config.watchFolders = [workspaceRoot];

// 3. Force resolver to prioritize local node_modules then root
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
