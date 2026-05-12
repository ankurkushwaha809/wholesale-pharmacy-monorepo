const axios = require('axios');

async function checkHealth() {
    try {
        const res = await axios.get('https://www.kuremedi.com/api/health');
        console.log("--- Server Health ---");
        console.log(res.data);
        console.log("----------------------");
    } catch (err) {
        console.error("Health Check Failed:", err.message);
    }
}

checkHealth();
