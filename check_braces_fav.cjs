const fs = require('fs');
const code = fs.readFileSync('Frontend/app/app/(tabs)/favorites.tsx', 'utf8');
let balance = 0;
let inString = false;
let quoteChar = '';
let inComment = false;
let inMultiLineComment = false;

for (let i = 0; i < code.length; i++) {
    const char = code[i];
    const nextChar = code[i+1];

    if (inComment) {
        if (char === '\n') inComment = false;
        continue;
    }
    if (inMultiLineComment) {
        if (char === '*' && nextChar === '/') {
            inMultiLineComment = false;
            i++;
        }
        continue;
    }
    if (inString) {
        if (char === quoteChar && code[i-1] !== '\\') inString = false;
        continue;
    }

    if (char === '/' && nextChar === '/') { inComment = true; i++; continue; }
    if (char === '/' && nextChar === '*') { inMultiLineComment = true; i++; continue; }
    if (char === '"' || char === "'" || char === '`') { inString = true; quoteChar = char; continue; }

    if (char === '{') balance++;
    if (char === '}') balance--;
}
console.log('Balance:', balance);
