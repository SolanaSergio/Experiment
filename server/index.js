const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;
const DATA_FILE = path.join(__dirname, 'brain_data.json');

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));

// Initialize data file if it doesn't exist
if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
        generation: 0,
        bestFitness: 0,
        brain: null,
        history: []
    }));
}

app.get('/api/brain', (req, res) => {
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        res.json(JSON.parse(data));
    } catch (err) {
        console.error('Read error:', err);
        res.status(500).json({ error: 'Failed to read brain data' });
    }
});

app.post('/api/brain', (req, res) => {
    try {
        const { brain, generation, bestFitness, history } = req.body;
        
        // Read existing to merge if needed, or just overwrite
        const currentData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        
        const newData = {
            brain: brain || currentData.brain,
            generation: generation ?? currentData.generation,
            bestFitness: Math.max(bestFitness ?? 0, currentData.bestFitness),
            history: history || currentData.history,
            lastSaved: Date.now()
        };

        fs.writeFileSync(DATA_FILE, JSON.stringify(newData, null, 2));
        console.log(`[Saved] Gen ${newData.generation} - Best: ${newData.bestFitness.toFixed(2)}`);
        res.json({ success: true });
    } catch (err) {
        console.error('Save error:', err);
        res.status(500).json({ error: 'Failed to save brain data' });
    }
});

app.listen(PORT, () => {
    console.log(`🧠 Genesis Brain Storage running on http://localhost:${PORT}`);
});
