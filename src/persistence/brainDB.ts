import { NeuralNetwork } from '../core/NeuralNetwork';
import type { LayerConfig, SynapseActivity } from '../core/NeuralNetwork';

export interface BrainSnapshot {
  id: string;
  fitness: number;
  generation: number;
  timestamp: number;
  creatureId: string;
  layers: LayerConfig[];
  weights: number[][][];
  biases: number[][];
  stats: {
    avgWeight: number;
    prunedRatio: number;
    totalSynapses: number;
  };
}

export interface WeightHistoryEntry {
  brainId: string;
  generation: number;
  timestamp: number;
  weights: number[][][];
  biases: number[][];
  fitness: number;
}

export interface ActivityRun {
  id: string;
  creatureId: string;
  brainId: string;
  startTime: number;
  endTime?: number;
  generation: number;
  finalFitness?: number;
}

export interface ActivityFrame {
  runId: string;
  tick: number;
  timestamp: number;
  activations: number[][];
  events: SynapseActivity[];
  outputs: number[];
  firingMask: boolean[][];
}

const DB_NAME = 'genesis_neural_db';
const DB_VERSION = 1;

let dbInstance: IDBDatabase | null = null;

export async function openDB(): Promise<IDBDatabase> {
  if (dbInstance) return dbInstance;

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);

    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains('recordBrains')) {
        const brainStore = db.createObjectStore('recordBrains', { keyPath: 'id' });
        brainStore.createIndex('fitness', 'fitness', { unique: false });
        brainStore.createIndex('generation', 'generation', { unique: false });
        brainStore.createIndex('timestamp', 'timestamp', { unique: false });
      }

      if (!db.objectStoreNames.contains('weightHistory')) {
        const historyStore = db.createObjectStore('weightHistory', { keyPath: ['brainId', 'generation'] });
        historyStore.createIndex('brainId', 'brainId', { unique: false });
        historyStore.createIndex('generation', 'generation', { unique: false });
      }

      if (!db.objectStoreNames.contains('activityRuns')) {
        const runsStore = db.createObjectStore('activityRuns', { keyPath: 'id' });
        runsStore.createIndex('creatureId', 'creatureId', { unique: false });
        runsStore.createIndex('startTime', 'startTime', { unique: false });
      }

      if (!db.objectStoreNames.contains('activityFrames')) {
        const framesStore = db.createObjectStore('activityFrames', { keyPath: ['runId', 'tick'] });
        framesStore.createIndex('runId', 'runId', { unique: false });
      }
    };
  });
}

export async function putRecordBrain(snapshot: BrainSnapshot): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('recordBrains', 'readwrite');
    const store = tx.objectStore('recordBrains');
    const request = store.put(snapshot);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getRecordBrains(): Promise<BrainSnapshot[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('recordBrains', 'readonly');
    const store = tx.objectStore('recordBrains');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function getBestBrain(): Promise<BrainSnapshot | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('recordBrains', 'readonly');
    const store = tx.objectStore('recordBrains');
    const index = store.index('fitness');
    const request = index.openCursor(null, 'prev');
    request.onsuccess = () => {
      const cursor = request.result;
      resolve(cursor ? cursor.value : null);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function putWeightHistory(entry: WeightHistoryEntry): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('weightHistory', 'readwrite');
    const store = tx.objectStore('weightHistory');
    const request = store.put(entry);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getWeightHistory(brainId: string): Promise<WeightHistoryEntry[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('weightHistory', 'readonly');
    const store = tx.objectStore('weightHistory');
    const index = store.index('brainId');
    const request = index.getAll(brainId);
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function createActivityRun(run: ActivityRun): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityRuns', 'readwrite');
    const store = tx.objectStore('activityRuns');
    const request = store.put(run);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function updateActivityRun(runId: string, updates: Partial<ActivityRun>): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityRuns', 'readwrite');
    const store = tx.objectStore('activityRuns');
    const getRequest = store.get(runId);
    
    getRequest.onsuccess = () => {
      if (getRequest.result) {
        const updated = { ...getRequest.result, ...updates };
        const putRequest = store.put(updated);
        putRequest.onsuccess = () => resolve();
        putRequest.onerror = () => reject(putRequest.error);
      } else {
        reject(new Error('Run not found'));
      }
    };
    getRequest.onerror = () => reject(getRequest.error);
  });
}

export async function getActivityRuns(): Promise<ActivityRun[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityRuns', 'readonly');
    const store = tx.objectStore('activityRuns');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function putActivityFrame(frame: ActivityFrame): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityFrames', 'readwrite');
    const store = tx.objectStore('activityFrames');
    const request = store.put(frame);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function putActivityFramesBatch(frames: ActivityFrame[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityFrames', 'readwrite');
    const store = tx.objectStore('activityFrames');
    
    frames.forEach(frame => store.put(frame));
    
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getActivityFrames(runId: string, startTick?: number, endTick?: number): Promise<ActivityFrame[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityFrames', 'readonly');
    const store = tx.objectStore('activityFrames');
    const index = store.index('runId');
    const request = index.getAll(runId);
    
    request.onsuccess = () => {
      let frames = request.result || [];
      if (startTick !== undefined) {
        frames = frames.filter(f => f.tick >= startTick);
      }
      if (endTick !== undefined) {
        frames = frames.filter(f => f.tick <= endTick);
      }
      frames.sort((a, b) => a.tick - b.tick);
      resolve(frames);
    };
    request.onerror = () => reject(request.error);
  });
}

export function createBrainSnapshot(
  brain: NeuralNetwork,
  fitness: number,
  generation: number,
  creatureId: string
): BrainSnapshot {
  const stats = brain.getNetworkStats();
  return {
    id: `brain_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    fitness,
    generation,
    timestamp: Date.now(),
    creatureId,
    layers: brain.layers,
    weights: brain.weights.map(l => l.map(r => [...r])),
    biases: brain.biases.map(l => [...l]),
    stats: {
      avgWeight: stats.avgWeight,
      prunedRatio: stats.prunedRatio,
      totalSynapses: stats.totalSynapses
    }
  };
}

export function restoreBrainFromSnapshot(snapshot: BrainSnapshot): NeuralNetwork {
  const brain = new NeuralNetwork(snapshot.layers);
  brain.weights = snapshot.weights.map(l => l.map(r => [...r]));
  brain.biases = snapshot.biases.map(l => [...l]);
  return brain;
}

export async function cleanupOldActivityFrames(keepRunIds: string[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('activityFrames', 'readwrite');
    const store = tx.objectStore('activityFrames');
    const request = store.openCursor();
    
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        if (!keepRunIds.includes(cursor.value.runId)) {
          cursor.delete();
        }
        cursor.continue();
      }
    };
    
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllData(): Promise<void> {
  const db = await openDB();
  const stores = ['recordBrains', 'weightHistory', 'activityRuns', 'activityFrames'];
  
  for (const storeName of stores) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}
