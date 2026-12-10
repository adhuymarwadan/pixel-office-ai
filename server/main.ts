import { startServer } from './http';
import { Office } from './office';

const PORT = 8787;

try {
  process.loadEnvFile('server/.env');
} catch {
  // server/.env boleh belum ada; mode AI belum aktif
}

const office = new Office();
office.start();
await startServer(office, { port: PORT, ai: () => ({ ready: false, reason: 'Fitur AI belum dipasang' }) });
console.log(`Server kantor jalan di http://127.0.0.1:${PORT}`);
