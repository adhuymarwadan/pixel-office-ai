import { CostLedger } from './ai/costs';
import { AiQueue } from './ai/queue';
import { loadConfig } from './config';
import { startServer } from './http';
import { Office } from './office';
import { Orchestrator } from './orchestrator';

const PORT = 8787;

try {
  process.loadEnvFile('server/.env');
} catch {
  // server/.env boleh belum ada; mode AI belum aktif
}

const cfg = loadConfig(process.env);
const ledger = new CostLedger('server/data/costs.json', cfg);
const office = new Office();
office.setCost(ledger.state());
ledger.onChange((s) => office.setCost(s));
const orchestrator = new Orchestrator(office, new AiQueue(cfg, ledger), cfg);
office.onChat((text) => {
  orchestrator.handleChat(text).catch((e) => console.error('[chat] gagal:', e instanceof Error ? e.message : e));
});
office.start();
await startServer(office, { port: PORT, ai: () => ({ ready: cfg.ready, reason: cfg.reason }) });
console.log(`Server kantor jalan di http://127.0.0.1:${PORT}`);
console.log(cfg.ready ? `AI aktif: ${cfg.baseUrl}, model CEO ${cfg.models.ceo}` : `AI belum aktif: ${cfg.reason}`);
