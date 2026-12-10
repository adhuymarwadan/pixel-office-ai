import { SimEngine } from '../src/sim/engine';
import { phaseAt } from '../src/sim/schedule';
import { ChatPool } from './ai/chatpool';
import { CostLedger } from './ai/costs';
import { Memory } from './ai/memory';
import { AiQueue } from './ai/queue';
import { loadConfig } from './config';
import { startServer } from './http';
import { Office } from './office';
import { Orchestrator } from './orchestrator';
import { ResultStore } from './results';

const PORT = 8787;
const CHAT_REFILL_MS = 20_000;   // paling banyak 3 panggilan obrolan per menit; sisa kuota untuk pesanan

try {
  process.loadEnvFile('server/.env');
} catch {
  // server/.env boleh belum ada; mode AI belum aktif
}

const cfg = loadConfig(process.env);
const ledger = new CostLedger('server/data/costs.json', cfg);
const queue = new AiQueue(cfg, ledger);

// obrolan kantor: engine mengambil kalimat AI dari stok, atau kalimat bawaan bila stok kosong
let chatPool: ChatPool | null = null;
const engine = new SimEngine({ pickLine: (id) => chatPool?.take(id) });
const office = new Office(engine);
const memory = new Memory();
office.subscribe((events) => memory.observe(events));
chatPool = new ChatPool(queue, memory, cfg, () => ({ minute: engine.clock.minute, phase: phaseAt(engine.clock.minute) }));
setInterval(() => void chatPool?.refill(), CHAT_REFILL_MS);

office.setCost(ledger.state());
ledger.onChange((s) => office.setCost(s));
const results = new ResultStore('server/data/results');
const orchestrator = new Orchestrator(office, queue, cfg, results);
office.onChat((text) => {
  orchestrator.handleChat(text).catch((e) => console.error('[chat] gagal:', e instanceof Error ? e.message : e));
});
office.start();
await startServer(office, { port: PORT, ai: () => ({ ready: cfg.ready, reason: cfg.reason }), results: (id) => results.get(id) });
console.log(`Server kantor jalan di http://127.0.0.1:${PORT}`);
console.log(cfg.ready ? `AI aktif: ${cfg.baseUrl}, model CEO ${cfg.models.ceo}` : `AI belum aktif: ${cfg.reason}`);
console.log(cfg.chat && cfg.ready ? 'Obrolan AI aktif' : 'Obrolan memakai kalimat bawaan');
