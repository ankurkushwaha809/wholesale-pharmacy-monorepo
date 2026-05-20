const fs = require('fs');
const path = require('path');

// 1. Read the central configuration
const configPath = path.join(__dirname, 'shared-config.json');
if (!fs.existsSync(configPath)) {
  console.error('Error: shared-config.json not found!');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const domain = config.BACKEND_DOMAIN;
const backendUrl = config.BACKEND_URL;
const apiUrl = config.API_URL;
const websiteUrl = config.WEBSITE_URL || 'https://kuremedi.duckdns.org';
const adminUrl = config.ADMIN_URL || 'https://admin-kuremedi.duckdns.org';

console.log('🔄 Synchronizing configuration across monorepo...');
console.log(`📍 Backend Domain: ${domain}`);
console.log(`📍 Backend URL: ${backendUrl}`);
console.log(`📍 API URL: ${apiUrl}`);
console.log(`📍 Website URL: ${websiteUrl}`);
console.log(`📍 Admin URL: ${adminUrl}\n`);

// Helper to update or create .env files
function updateEnvFile(filePath, envUpdates) {
  let content = '';
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, 'utf8');
  }

  const lines = content.split(/\r?\n/);
  for (const [key, value] of Object.entries(envUpdates)) {
    let found = false;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith(`${key}=`)) {
        lines[i] = `${key}=${value}`;
        found = true;
        break;
      }
    }
    if (!found) {
      lines.push(`${key}=${value}`);
    }
  }

  // Filter out empty trailing lines, then join and write
  fs.writeFileSync(filePath, lines.join('\n').trim() + '\n', 'utf8');
  console.log(`✅ Updated .env file: ${path.relative(__dirname, filePath)}`);
}

// Helper to update JSON configs (like eas.json)
function updateEasJson(filePath, newUrl) {
  if (!fs.existsSync(filePath)) return;
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (data.build) {
      Object.keys(data.build).forEach((profile) => {
        if (data.build[profile] && data.build[profile].env) {
          data.build[profile].env.EXPO_PUBLIC_API_URL = newUrl;
        }
      });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log(`✅ Updated eas.json file: ${path.relative(__dirname, filePath)}`);
  } catch (err) {
    console.error(`❌ Error updating eas.json at ${filePath}:`, err.message);
  }
}

// Helper to update TS/JS source config constants
function updateConfigSource(filePath, newUrl) {
  if (!fs.existsSync(filePath)) return;
  try {
    let content = fs.readFileSync(filePath, 'utf8');
    // Match: const DEFAULT_API_URL = "..." or '...'
    const updated = content.replace(
      /(const DEFAULT_API_URL\s*=\s*['"])(https?:\/\/[^'"]+)(['"];)/,
      `$1${newUrl}$3`
    );
    if (content !== updated) {
      fs.writeFileSync(filePath, updated, 'utf8');
      console.log(`✅ Updated source config: ${path.relative(__dirname, filePath)}`);
    }
  } catch (err) {
    console.error(`❌ Error updating source config at ${filePath}:`, err.message);
  }
}

// 2. Syncing configs

// --- Admin Panel ---
const adminEnvPath = path.join(__dirname, 'Frontend', 'admin', '.env.local');
updateEnvFile(adminEnvPath, {
  VITE_BASE_URL: apiUrl
});

// --- Website ---
const websiteEnvPath = path.join(__dirname, 'Frontend', 'website', '.env.local');
updateEnvFile(websiteEnvPath, {
  NEXT_PUBLIC_API_URL: apiUrl,
  NEXT_PUBLIC_UPLOAD_BASE: backendUrl
});

// --- MR Mobile App ---
const mrAppEasPath = path.join(__dirname, 'Frontend', 'mrapp', 'eas.json');
updateEasJson(mrAppEasPath, apiUrl);

const mrAppConfigPath = path.join(__dirname, 'Frontend', 'mrapp', 'src', 'config.ts');
updateConfigSource(mrAppConfigPath, apiUrl);

// --- General App ---
const appEasPath = path.join(__dirname, 'Frontend', 'app', 'eas.json');
updateEasJson(appEasPath, apiUrl);

const appConfigPath = path.join(__dirname, 'Frontend', 'app', 'src', 'config.ts');
updateConfigSource(appConfigPath, apiUrl);

// --- Backend environment ---
const backendEnvPath = path.join(__dirname, 'backend', '.env');
updateEnvFile(backendEnvPath, {
  ALLOWED_ORIGINS: `${backendUrl},https://www.${domain},${websiteUrl},${adminUrl}`
});

console.log('\n🎉 Configuration synchronization finished successfully!');
console.log('💡 Note: Remember to restart your backend server if it is currently running.');
