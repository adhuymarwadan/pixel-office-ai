import { describe, expect, it } from 'vitest';
import { OFFICE, ROOM_LABELS, roomAt } from './map';
import type { RoomId } from './types';

const isBlocked = (p: { x: number; z: number }) => OFFICE.blocked[Math.floor(p.z)][Math.floor(p.x)];

describe('OFFICE', () => {
  it('punya jumlah meja per ruang sesuai spec 4.1', () => {
    const count = (room: RoomId) => OFFICE.furniture.filter((f) => f.kind === 'desk' && f.room === room).length;
    expect(count('tech')).toBe(4);
    expect(count('design')).toBe(2);
    expect(count('research')).toBe(2);
    expect(count('management')).toBe(2);
  });

  it('punya 8 kursi rapat di ruang rapat', () => {
    expect(OFFICE.meetingSeats.length).toBe(8);
    for (const s of OFFICE.meetingSeats) expect(roomAt(OFFICE, s)).toBe('meeting');
  });

  it('punya minimal 10 titik unik di ruang istirahat', () => {
    expect(OFFICE.loungeSpots.length).toBeGreaterThanOrEqual(10);
    expect(new Set(OFFICE.loungeSpots.map((p) => `${p.x},${p.z}`)).size).toBe(OFFICE.loungeSpots.length);
    for (const s of OFFICE.loungeSpots) expect(roomAt(OFFICE, s)).toBe('lounge');
  });

  it('semua titik penting tidak berada di sel terblokir', () => {
    const points = [
      OFFICE.entrance, OFFICE.pesananDesk, OFFICE.lobbySofa, OFFICE.handoverSpot,
      ...Object.values(OFFICE.desk), ...OFFICE.meetingSeats, ...OFFICE.loungeSpots, ...OFFICE.doors,
    ];
    for (const p of points) expect(isBlocked(p)).toBe(false);
  });

  it('titik lobby berada di lobby', () => {
    for (const p of [OFFICE.entrance, OFFICE.pesananDesk, OFFICE.lobbySofa, OFFICE.handoverSpot]) {
      expect(roomAt(OFFICE, p)).toBe('lobby');
    }
  });

  it('roomAt mengenali ruang meja agent', () => {
    expect(roomAt(OFFICE, OFFICE.desk.rina)).toBe('tech');
    expect(roomAt(OFFICE, OFFICE.desk.david)).toBe('research');
    expect(roomAt(OFFICE, OFFICE.desk.sarah)).toBe('design');
    expect(roomAt(OFFICE, OFFICE.desk.maya)).toBe('management');
  });

  it('punya label Indonesia untuk 7 ruang', () => {
    expect(ROOM_LABELS).toEqual({
      tech: 'Ruang Teknologi', design: 'Studio Desain', research: 'Riset dan Mutu',
      management: 'Ruang Manajemen', meeting: 'Ruang Rapat', lounge: 'Ruang Istirahat', lobby: 'Lobby',
    });
  });
});
