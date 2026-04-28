const fs = require('fs');
const code = fs.readFileSync('Frontend/app/app/orders.tsx', 'utf8');
let balance = 0;
let line = 1;
let col = 1;

for (let i = 0; i < code.length; i++) {
    const char = code[i];
    if (char === '\n') { line++; col = 1; } else { col++; }
    
    if (char === '{') { balance++; }
    if (char === '}') { 
        balance--; 
        if (balance < 0) {
            console.log(`Extra closing brace at line ${line}, col ${col}`);
            balance = 0; // reset to find more
        }
    }
}
if (balance > 0) console.log(`Unclosed opening braces: ${balance}`);
