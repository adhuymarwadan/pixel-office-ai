import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../src/sim/types';
import { Office } from './office';

function record(office: Office): SimEvent[] {
  const got: SimEvent[] = [];
  office.subscribe((events) => got.push(...events));
  return got;
}

describe('Office', () => {
  it('perintah lompat jam menyiarkan clock_tick', () => {
    const office = new Office();
    const got = record(office);
    office.command({ cmd: 'jump', minute: 720 });
    expect(got).toContainEqual({ type: 'clock_tick', minute: 720, phase: 'break' });
  });

  it('saat dijeda, step tidak menyiarkan apa pun', () => {
    const office = new Office();
    office.command({ cmd: 'jump', minute: 600 });
    office.command({ cmd: 'pause', value: true });
    const got = record(office);
    for (let i = 0; i < 20; i++) office.step(0.1);
    expect(got).toEqual([]);
  });

  it('chat disiarkan dan tersimpan di snapshot', () => {
    const office = new Office();
    const got = record(office);
    office.addChat('user', 'halo');
    const msg = { type: 'chat_message', id: 'c1', from: 'user', text: 'halo', attachments: [] };
    expect(got).toContainEqual(msg);
    expect(office.snapshot()).toContainEqual(msg);
  });

  it('perintah chat memanggil handler onChat', () => {
    const office = new Office();
    const texts: string[] = [];
    office.onChat((t) => texts.push(t));
    office.command({ cmd: 'chat', text: 'halo' });
    expect(texts).toEqual(['halo']);
  });

  it('riwayat chat dibatasi 50 pesan terakhir', () => {
    const office = new Office();
    for (let i = 0; i < 60; i++) office.addChat('user', `pesan ${i}`);
    const chats = office.snapshot().filter((e) => e.type === 'chat_message');
    expect(chats).toHaveLength(50);
    expect(chats[0]).toMatchObject({ text: 'pesan 10' });
  });

  it('biaya disiarkan dan ikut di snapshot', () => {
    const office = new Office();
    const got = record(office);
    office.setCost({ spentUsd: 0.01, todayUsd: 0.01, budgetUsd: 3.5, stopped: false });
    const ev = { type: 'cost_updated', spentUsd: 0.01, todayUsd: 0.01, budgetUsd: 3.5, stopped: false };
    expect(got).toContainEqual(ev);
    expect(office.snapshot()).toContainEqual(ev);
  });
});
