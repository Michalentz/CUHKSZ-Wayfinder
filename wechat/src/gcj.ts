/**
 * GCJ-02 (the offset coordinate system that mainland China requires for published maps, and the
 * one wx.onLocationChange reports) to WGS-84 (GPS, and the OpenStreetMap data the campus map is
 * built from). On the campus the two differ by roughly 300–600 m, so without this the blue dot
 * would sit in the wrong place.
 *
 * The forward transform is the widely published open formula (Krasovsky 1940 ellipsoid). It has
 * no closed-form inverse, so the inverse is found by iteration; five rounds bring it within a few
 * centimetres, far below the accuracy of a phone's position.
 */

const A = 6378245.0;
const EE = 0.00669342162296594323;

function dLat(x: number, y: number) {
  let r = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  r += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  r += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  r += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return r;
}

function dLon(x: number, y: number) {
  let r = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  r += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  r += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  r += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return r;
}

/** Outside mainland China the two systems are the same. */
const outsideChina = (lat: number, lon: number) => lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;

/** WGS-84 → GCJ-02. */
export function wgs84ToGcj02(lat: number, lon: number): { lat: number; lon: number } {
  if (outsideChina(lat, lon)) return { lat, lon };
  let la = dLat(lon - 105.0, lat - 35.0);
  let lo = dLon(lon - 105.0, lat - 35.0);
  const rad = (lat / 180.0) * Math.PI;
  let magic = Math.sin(rad);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  la = (la * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * Math.PI);
  lo = (lo * 180.0) / ((A / sqrtMagic) * Math.cos(rad) * Math.PI);
  return { lat: lat + la, lon: lon + lo };
}

/** GCJ-02 → WGS-84, by iterating the forward transform. */
export function gcj02ToWgs84(lat: number, lon: number): { lat: number; lon: number } {
  if (outsideChina(lat, lon)) return { lat, lon };
  let wLat = lat;
  let wLon = lon;
  for (let i = 0; i < 5; i++) {
    const g = wgs84ToGcj02(wLat, wLon);
    wLat += lat - g.lat;
    wLon += lon - g.lon;
  }
  return { lat: wLat, lon: wLon };
}
