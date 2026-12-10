// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EventSource } from '../sim/types';
import { Hud } from './Hud';

afterEach(cleanup);

function fakeSource(): EventSource {
  return {
    subscribe: vi.fn(() => () => {}), start: vi.fn(), stop: vi.fn(), setPaused: vi.fn(), paused: false,
    jumpTo: vi.fn(), restart: vi.fn(), acceptOrder: vi.fn(), canAcceptOrder: vi.fn(() => ({ ok: true as const })),
  };
}

function setup(paused = false) {
  const source = fakeSource();
  const onPixelatedChange = vi.fn();
  const onPausedChange = vi.fn();
  render(<Hud source={source} minute={725} paused={paused} pixelated onPixelatedChange={onPixelatedChange} onPausedChange={onPausedChange} />);
  return { source, onPixelatedChange, onPausedChange };
}

describe('Hud', () => {
  it('menampilkan jam', () => {
    setup();
    expect(screen.getByText('12:05')).toBeTruthy();
  });

  it('lompat jam dan mulai ulang', async () => {
    const { source } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Ke jam istirahat' }));
    expect(source.jumpTo).toHaveBeenCalledWith(720);
    await userEvent.click(screen.getByRole('button', { name: 'Ke jam rapat' }));
    expect(source.jumpTo).toHaveBeenCalledWith(900);
    await userEvent.click(screen.getByRole('button', { name: 'Mulai ulang' }));
    expect(source.restart).toHaveBeenCalled();
  });

  it('Jeda menjeda, Lanjut melanjutkan', async () => {
    const a = setup(false);
    await userEvent.click(screen.getByRole('button', { name: 'Jeda' }));
    expect(a.source.setPaused).toHaveBeenCalledWith(true);
    expect(a.onPausedChange).toHaveBeenCalledWith(true);
    cleanup();
    const b = setup(true);
    await userEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(b.source.setPaused).toHaveBeenCalledWith(false);
  });

  it('kotak Tampilan pixel memanggil onPixelatedChange', async () => {
    const { onPixelatedChange } = setup();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Tampilan pixel' }));
    expect(onPixelatedChange).toHaveBeenCalledWith(false);
  });

  it('menampilkan pemberitahuan koneksi bila ada', () => {
    render(<Hud source={fakeSource()} minute={600} paused={false} pixelated onPixelatedChange={() => {}} notice="Terputus dari server, menyambung lagi…" />);
    expect(screen.getByText('Terputus dari server, menyambung lagi…')).toBeTruthy();
  });

  describe('meter biaya AI', () => {
    const cost = { spentUsd: 0.0123, todayUsd: 0.0123, budgetUsd: 3.5, stopped: false };
    const show = (ai: Parameters<typeof Hud>[0]['ai']) =>
      render(<Hud source={fakeSource()} minute={600} paused={false} pixelated onPixelatedChange={() => {}} ai={ai} />);

    it('menampilkan biaya terpakai dan batas dengan koma desimal', () => {
      show({ info: { ready: true, reason: null }, cost });
      expect(screen.getByText('Biaya AI: $0,0123 / $3,50')).toBeTruthy();
      expect(screen.queryByText(/berhenti/)).toBeNull();
    });

    it('memberi tanda saat batas biaya tercapai', () => {
      show({ info: { ready: true, reason: null }, cost: { ...cost, spentUsd: 3.5, stopped: true } });
      expect(screen.getByText('Biaya AI: $3,5000 / $3,50 (berhenti: batas tercapai)')).toBeTruthy();
    });

    it('memberi tahu bila AI belum aktif', () => {
      show({ info: { ready: false, reason: 'Kunci API belum diisi di server/.env' }, cost: null });
      expect(screen.getByText('AI belum aktif: Kunci API belum diisi di server/.env')).toBeTruthy();
    });

    it('tanpa prop ai tidak ada meter (mode lokal)', () => {
      setup();
      expect(screen.queryByText(/Biaya AI/)).toBeNull();
    });
  });
});
