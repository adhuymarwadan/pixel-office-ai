import type { AgentId, OrderId } from './types';

export interface OrderStep { label: string; agents: AgentId[] }

/**
 * Langkah lengkap sebuah pesanan dari langkah kerjanya (spec 5): terima di lobby, rapat kebutuhan,
 * langkah kerja, tim berkumpul di ruang rapat, serah terima di lobby. Langkah kerja = steps.slice(2, -2).
 */
export function buildSteps(work: OrderStep[]): OrderStep[] {
  const team = [...new Set(work.flatMap((s) => s.agents))];
  return [
    { label: 'Customer datang, CEO menerima pesanan', agents: ['customer', 'ceo'] },
    { label: 'Rapat kebutuhan, Maya menugaskan tim', agents: ['ceo', 'maya', 'customer', ...team] },
    ...work,
    { label: 'Tim berkumpul memeriksa hasil', agents: ['ceo', ...team] },
    { label: 'CEO menyerahkan hasil di lobby', agents: ['ceo', 'customer'] },
  ];
}

function order(title: string, work: OrderStep[]): { title: string; steps: OrderStep[] } {
  return { title, steps: buildSteps(work) };
}

export const ORDERS: Record<OrderId, { title: string; steps: OrderStep[] }> = {
  website: order('Website sistem', [
    { label: 'Michael menyusun kebutuhan', agents: ['michael'] },
    { label: 'Sarah merancang layar', agents: ['sarah'] },
    { label: 'Alex dan Rina membangun website', agents: ['alex', 'rina'] },
    { label: 'Raka meluncurkan website', agents: ['raka'] },
    { label: 'David menguji', agents: ['david'] },
  ]),
  apk: order('Aplikasi Android (APK)', [
    { label: 'Michael menyusun kebutuhan', agents: ['michael'] },
    { label: 'Sarah merancang layar', agents: ['sarah'] },
    { label: 'Bima dan Rina membangun aplikasi', agents: ['bima', 'rina'] },
    { label: 'Raka membuat build APK', agents: ['raka'] },
    { label: 'David menguji', agents: ['david'] },
  ]),
  design: order('Desain (logo dan poster)', [
    { label: 'Michael meriset referensi', agents: ['michael'] },
    { label: 'Sarah dan Laras membuat logo dan poster', agents: ['sarah', 'laras'] },
    { label: 'David memeriksa konsistensi', agents: ['david'] },
  ]),
};
