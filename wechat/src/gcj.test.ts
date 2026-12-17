import { describe, expect, it } from 'vitest';
import { gcj02ToWgs84, wgs84ToGcj02 } from './gcj';

const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const k = Math.PI / 180;
  const x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k);
  const y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371000;
};

describe('GCJ-02 (what wx.onLocationChange reports) and WGS-84 (what the OpenStreetMap data uses)', () => {
  const campus = { lat: 22.6926, lon: 114.2105 };

  it('shifts a point on the campus by a few hundred metres, as the published transform does in Shenzhen', () => {
    const g = wgs84ToGcj02(campus.lat, campus.lon);
    const d = metres(campus, g);
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(800);
  });

  it('turns a GCJ-02 fix back into WGS-84 to well under a metre', () => {
    for (const p of [campus, { lat: 22.70, lon: 114.21 }, { lat: 22.68, lon: 114.22 }]) {
      const g = wgs84ToGcj02(p.lat, p.lon);
      const back = gcj02ToWgs84(g.lat, g.lon);
      expect(metres(p, back)).toBeLessThan(0.05);
    }
  });

  it('leaves points outside China unchanged', () => {
    const london = { lat: 51.5, lon: -0.12 };
    expect(wgs84ToGcj02(london.lat, london.lon)).toEqual(london);
    expect(gcj02ToWgs84(london.lat, london.lon)).toEqual(london);
  });
});
