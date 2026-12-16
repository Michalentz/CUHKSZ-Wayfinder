import { describe, expect, it } from 'vitest';
import { campusClock, campusEpoch, formatHM } from './campusTime';
import { directionOf, lightPhase, moonAt, previewMoment, sunAt, sunTimesOn, toDegrees } from './solar';
import { lampThreshold, LAMP_ON_RANGE, moonlightAt, nightAt, paletteAt, SKY_KEYS, starsAt, windowGlowAt } from './skyPalette';

const hm = (epoch: number) => formatHM(campusClock(epoch).minutes);
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return campusEpoch(date, h * 60 + m);
};

describe('the sun over the campus', () => {
  const dec7 = sunTimesOn('2026-12-07');

  it('rises and sets at the right times for Shenzhen in December (campus time)', () => {
    // SunCalc at 22.6905 N, 114.2035 E, to the nearest minute
    expect(hm(dec7.sunrise)).toBe('06:52');
    expect(hm(dec7.solarNoon)).toBe('12:16');
    expect(hm(dec7.sunset)).toBe('17:40');
    expect(dec7.dawn).toBeLessThan(dec7.sunrise);
    expect(dec7.dusk).toBeGreaterThan(dec7.sunset);
  });

  it('stands about 44.8° high and due south at noon in December', () => {
    const s = sunAt(dec7.solarNoon);
    // 90° − latitude 22.69° − declination about 22.6°
    expect(toDegrees(s.altitude)).toBeCloseTo(44.76, 1);
    expect(s.dir[2]).toBeGreaterThan(0.7); // +z is south
    expect(Math.abs(s.dir[0])).toBeLessThan(0.01);
  });

  it('rises in the south-east in winter and is up much longer in June', () => {
    const r = sunAt(dec7.sunrise + 60_000);
    expect(r.dir[0]).toBeGreaterThan(0.8); // east
    expect(r.dir[2]).toBeGreaterThan(0.3); // and south of east
    const june = sunTimesOn('2026-06-21');
    expect((june.sunset - june.sunrise) / 3600_000).toBeGreaterThan(13);
    expect((dec7.sunset - dec7.sunrise) / 3600_000).toBeLessThan(11);
  });

  it('turns altitude and azimuth into unit scene directions', () => {
    for (const [alt, az] of [[0, 0], [0.3, 1], [-0.2, -2], [1.4, 3]]) {
      const d = directionOf(alt, az);
      expect(Math.hypot(...d)).toBeCloseTo(1, 9);
      expect(d[1]).toBeCloseTo(Math.sin(alt), 9);
    }
    // azimuth +90° (SunCalc: west of south) points to -x
    expect(directionOf(0, Math.PI / 2)[0]).toBeCloseTo(-1, 9);
  });

  it('names the phases of the day', () => {
    const d = '2026-12-07';
    expect(lightPhase(sunAt(at(d, '03:00')))).toBe('night');
    expect(lightPhase(sunAt(dec7.dawn + 10 * 60_000))).toBe('dawn');
    expect(lightPhase(sunAt(dec7.sunrise + 10 * 60_000))).toBe('sunrise');
    expect(lightPhase(sunAt(at(d, '10:00')))).toBe('morning');
    expect(lightPhase(sunAt(at(d, '15:00')))).toBe('afternoon');
    expect(lightPhase(sunAt(dec7.sunset - 10 * 60_000))).toBe('sunset');
    expect(lightPhase(sunAt(dec7.dusk - 10 * 60_000))).toBe('dusk');
    expect(lightPhase(sunAt(at(d, '22:00')))).toBe('night');
  });

  it('previews morning, sunset and night on the same campus day without touching the clock', () => {
    const now = at('2026-12-07', '12:20');
    for (const kind of ['morning', 'noon', 'sunset', 'night'] as const) {
      expect(campusClock(previewMoment(kind, now)).date, kind).toBe('2026-12-07');
    }
    expect(lightPhase(sunAt(previewMoment('morning', now)))).toBe('morning');
    expect(lightPhase(sunAt(previewMoment('sunset', now)))).toBe('sunset');
    expect(lightPhase(sunAt(previewMoment('night', now)))).toBe('night');
    expect(toDegrees(sunAt(previewMoment('noon', now)).altitude)).toBeGreaterThan(44);
  });
});

describe('the moon', () => {
  it('is full on 24 December 2026 and new on 9 December 2026', () => {
    expect(moonAt(at('2026-12-24', '20:00')).fraction).toBeGreaterThan(0.98);
    expect(moonAt(at('2026-12-09', '20:00')).fraction).toBeLessThan(0.02);
    expect(moonAt(at('2026-12-17', '20:00')).waxing).toBe(true);
  });
});

describe('sky palette', () => {
  it('uses the keyframes at their altitudes and clamps beyond them', () => {
    for (const k of SKY_KEYS) expect(paletteAt(k.alt).zenith).toEqual(k.zenith);
    expect(paletteAt(-60)).toEqual(paletteAt(-18));
    expect(paletteAt(89)).toEqual(paletteAt(60));
  });

  it('changes smoothly: a tenth of a degree never jumps a colour by more than 2%', () => {
    for (let a = -20; a < 62; a += 0.1) {
      const p = paletteAt(a);
      const q = paletteAt(a + 0.1);
      for (const c of ['zenith', 'horizonSun', 'horizonAway', 'fog', 'sun', 'hemiSky', 'hemiGround'] as const) {
        for (let i = 0; i < 3; i++) expect(Math.abs(p[c][i] - q[c][i]), `${c} at ${a.toFixed(1)}°`).toBeLessThan(0.02);
      }
    }
  });

  it('brightens the sun as it climbs and gives no sunlight at night', () => {
    let last = -1;
    for (let a = -20; a <= 62; a += 0.5) {
      const p = paletteAt(a);
      expect(p.sunIntensity).toBeGreaterThanOrEqual(last);
      last = p.sunIntensity;
    }
    expect(paletteAt(-5).sunIntensity).toBe(0);
    // the night stays readable: the sky light never drops below most of its daytime value
    expect(paletteAt(-30).hemiIntensity).toBeGreaterThan(0.6 * paletteAt(60).hemiIntensity);
  });

  it('lights windows from before sunset, then headlights, then stars', () => {
    expect(windowGlowAt(30)).toBe(0);
    expect(windowGlowAt(2)).toBeGreaterThan(0.3);
    expect(windowGlowAt(-6)).toBe(1);
    expect(nightAt(10)).toBe(0);
    expect(nightAt(-10)).toBe(1);
    expect(starsAt(-4)).toBe(0);
    expect(starsAt(-15)).toBe(1);
  });

  it('switches streetlights on one by one within a few degrees of sunset', () => {
    expect(lampThreshold(0)).toBe(LAMP_ON_RANGE[0]);
    expect(lampThreshold(1)).toBe(LAMP_ON_RANGE[1]);
    expect(LAMP_ON_RANGE[1] - LAMP_ON_RANGE[0]).toBeLessThanOrEqual(5);
  });

  it('gives moonlight only when the moon is up, more when it is full', () => {
    expect(moonlightAt(-10, 1)).toBe(0);
    expect(moonlightAt(40, 1)).toBeGreaterThan(moonlightAt(40, 0.1));
  });
});
