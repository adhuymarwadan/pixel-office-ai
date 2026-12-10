// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrderControls } from './OrderControls';
import type { ActiveOrder } from './store';

afterEach(cleanup);

const order = (paused: ActiveOrder['paused']): ActiveOrder => ({
  id: 'website', title: 'Website sistem', current: 1, paused,
  steps: [{ label: 'Langkah satu', done: true }, { label: 'Langkah dua', done: false }, { label: 'Langkah tiga', done: false }],
});

describe('OrderControls', () => {
  it('nonaktif dengan alasan saat tidak bisa menerima', () => {
    render(<OrderControls check={{ ok: false, reason: 'Sedang istirahat' }} order={null} onAccept={() => {}} />);
    expect(screen.getByRole('button', { name: 'Terima pesanan' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Sedang istirahat')).toBeTruthy();
  });

  it('memilih pesanan memanggil onAccept dengan id-nya', async () => {
    const onAccept = vi.fn();
    render(<OrderControls check={{ ok: true }} order={null} onAccept={onAccept} />);
    await userEvent.click(screen.getByRole('button', { name: 'Terima pesanan' }));
    expect(screen.getByRole('button', { name: 'Website sistem' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Desain (logo dan poster)' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Aplikasi Android (APK)' }));
    expect(onAccept).toHaveBeenCalledWith('apk');
  });

  it('menu yang terbuka tertutup saat tombol nonaktif dan tidak muncul lagi sendiri', async () => {
    const { rerender } = render(<OrderControls check={{ ok: true }} order={null} onAccept={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Terima pesanan' }));
    expect(screen.getByRole('button', { name: 'Website sistem' })).toBeTruthy();
    rerender(<OrderControls check={{ ok: false, reason: 'Sedang istirahat' }} order={null} onAccept={() => {}} />);
    rerender(<OrderControls check={{ ok: true }} order={null} onAccept={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Website sistem' })).toBeNull();
  });

  it('saat pesanan berjalan: tombol nonaktif dan kartu menampilkan langkah', () => {
    render(<OrderControls check={{ ok: true }} order={order(null)} onAccept={() => {}} />);
    expect(screen.getByRole('button', { name: 'Terima pesanan' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Pesanan lain sedang berjalan')).toBeTruthy();
    expect(screen.getByText('Pesanan aktif')).toBeTruthy();
    expect(screen.getByText('Website sistem')).toBeTruthy();
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['✓ Langkah satu', '▶ Langkah dua', '○ Langkah tiga']);
    expect(screen.queryByText(/Ditunda/)).toBeNull();
  });

  it('menampilkan Ditunda: istirahat atau Ditunda: rapat', () => {
    const { rerender } = render(<OrderControls check={{ ok: true }} order={order('istirahat')} onAccept={() => {}} />);
    expect(screen.getByText('Ditunda: istirahat')).toBeTruthy();
    rerender(<OrderControls check={{ ok: true }} order={order('rapat')} onAccept={() => {}} />);
    expect(screen.getByText('Ditunda: rapat')).toBeTruthy();
  });
});
