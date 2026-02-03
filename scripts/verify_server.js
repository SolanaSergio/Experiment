import http from 'http';

const data = JSON.stringify({
    brain: { test: "data" },
    generation: 999,
    bestFitness: 42,
    history: []
});

const options = {
    hostname: 'localhost',
    port: 3001,
    path: '/api/brain',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

console.log("Testing Persistence Server...");

const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);

    res.on('data', (d) => {
        process.stdout.write(d);
    });

    res.on('end', () => {
        console.log('\n\nSave confirmed. Checking read...');
        // Read it back
        http.get('http://localhost:3001/api/brain', (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                const json = JSON.parse(body);
                if (json.generation === 999 && json.bestFitness === 42) {
                    console.log("SUCCESS: Data persisted correctly!");
                } else {
                    console.error("FAILURE: Data mismatch.", json);
                }
            });
        });
    });
});

req.on('error', (error) => {
    console.error('Error:', error);
});

req.write(data);
req.end();
