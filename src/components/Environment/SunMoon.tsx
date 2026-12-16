import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { smoothstep } from '../../services/skyPalette';
import { env, envUniforms } from './environment';

/**
 * The sun and the moon as bodies in the scene (owner, Prompt 15, D37), where the real ones are
 * for the campus at the moment shown (SunCalc, D23): they rise, cross the sky and set with the
 * clock, the moon showing its real phase. They are drawn far larger than life (the sun about
 * 6°, the moon about 4.5° across, against half a degree), so they can be seen; that size is an
 * AI choice (SOURCE_AUDIT §7.5, P15-2). Each is a camera-facing card a fixed distance from the
 * camera, so it behaves like something very far away, and hills and clouds pass in front of it.
 */
const DISTANCE = 3000;
const SUN_RADIUS = Math.tan(THREE.MathUtils.degToRad(3)) * DISTANCE;
const MOON_RADIUS = Math.tan(THREE.MathUtils.degToRad(2.2)) * DISTANCE;
/** the card reaches this many body radii out from the centre (room for the glow and rays) */
const SUN_CARD = 4;
const MOON_CARD = 2.6;

const billboardVertex = /* glsl */ `
uniform vec3 uCentre;
uniform float uHalf;
uniform vec3 uRight;
uniform vec3 uUp;
varying vec2 vP;
void main() {
  vP = position.xy;
  vec3 p = uCentre + (uRight * position.x + uUp * position.y) * uHalf;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const sunFragment = /* glsl */ `
uniform vec3 uSunColour;
uniform float uRisen;
uniform float uLow;
uniform float uTime;
varying vec2 vP;
void main() {
  float r = length(vP) * ${SUN_CARD.toFixed(1)};
  float a = atan(vP.y, vP.x);
  // white-gold by day, deep orange low in the sky
  vec3 core = mix(vec3(1.0, 0.96, 0.82), uSunColour * vec3(1.05, 0.85, 0.65), uLow);
  // a slowly boiling surface, brighter in the middle
  float boil = 0.05 * sin(a * 5.0 + uTime * 0.5 + r * 7.0) * sin(r * 9.0 - uTime * 0.7);
  float disc = smoothstep(1.0, 0.965, r);
  vec3 discCol = core * (0.9 + 0.12 * sqrt(max(0.0, 1.0 - r * r)) + boil);
  // a soft corona and two sets of slowly turning cartoon rays
  float corona = exp(-max(r - 1.0, 0.0) * 1.7);
  float rays = pow(abs(sin(a * 6.0 + uTime * 0.10)), 12.0) + 0.6 * pow(abs(sin(a * 9.0 - uTime * 0.07 + 1.0)), 16.0);
  rays *= smoothstep(${SUN_CARD.toFixed(1)}, 1.1, r) * step(1.0, r);
  float glow = clamp(corona * 0.6 + rays * 0.45 * (1.0 - 0.4 * uLow), 0.0, 1.0) * (1.0 - disc);
  vec3 glowCol = mix(core, uSunColour, 0.55);
  vec3 col = discCol * disc + glowCol * glow;
  float alpha = max(disc, glow) * uRisen * smoothstep(${SUN_CARD.toFixed(1)}, ${(SUN_CARD * 0.8).toFixed(1)}, r);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const moonFragment = /* glsl */ `
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uSunDir;
uniform float uFraction;
uniform float uVisible;
uniform float uNight;
varying vec2 vP;
float crater(vec2 uv, vec2 c, float r) {
  float d = length(uv - c) / r;
  // dark floor, bright rim
  return 1.0 - 0.22 * smoothstep(1.0, 0.6, d) + 0.12 * smoothstep(0.75, 1.0, d) * smoothstep(1.25, 1.0, d);
}
void main() {
  vec2 uv = vP * ${MOON_CARD.toFixed(1)};
  float r = length(uv);
  // which way the sun is, on the card: the lit side faces it
  vec2 toSun = vec2(dot(uSunDir, uRight), dot(uSunDir, uUp));
  toSun = length(toSun) > 1e-4 ? normalize(toSun) : vec2(1.0, 0.0);
  float x = dot(uv, toSun);
  float y = dot(uv, vec2(-toSun.y, toSun.x));
  float edge = (1.0 - 2.0 * uFraction) * sqrt(max(0.0, 1.0 - y * y));
  float lit = smoothstep(edge - 0.05, edge + 0.05, x);
  // seas (darker patches) and craters, fixed to the face the moon always shows
  float seas = 0.5 + 0.5 * sin(uv.x * 3.1 + 1.3) * sin(uv.y * 2.7 - 0.4);
  seas = smoothstep(0.55, 0.85, seas * (0.7 + 0.3 * sin(uv.x * 5.3 + uv.y * 4.1)));
  float c = crater(uv, vec2(-0.32, -0.45), 0.16) * crater(uv, vec2(0.38, 0.22), 0.11) * crater(uv, vec2(0.1, 0.55), 0.09)
          * crater(uv, vec2(-0.55, 0.18), 0.08) * crater(uv, vec2(0.52, -0.38), 0.13) * crater(uv, vec2(-0.05, -0.08), 0.07);
  vec3 face = vec3(0.95, 0.93, 0.86) * (1.0 - 0.22 * seas) * c * (0.9 + 0.1 * sqrt(max(0.0, 1.0 - r * r)));
  vec3 earthshine = vec3(0.12, 0.14, 0.2) * (1.0 - 0.3 * seas);
  float disc = smoothstep(1.0, 0.96, r);
  // by day only the lit part shows, pale; at night the dark part glows faintly too
  float discA = disc * mix(lit * 0.75, max(lit, 0.9), uNight);
  vec3 col = mix(earthshine, face, lit);
  float halo = exp(-max(r - 1.0, 0.0) * 2.6) * (1.0 - disc) * 0.32 * uNight * (0.3 + 0.7 * uFraction);
  vec3 outCol = col * disc + vec3(0.75, 0.82, 1.0) * halo;
  float alpha = max(discA, halo) * uVisible * smoothstep(${MOON_CARD.toFixed(1)}, ${(MOON_CARD * 0.8).toFixed(1)}, r);
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(outCol, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const right = new THREE.Vector3();
const up = new THREE.Vector3();

export function SunMoon() {
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const shared = useMemo(() => ({ uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) } }), []);
  const sun = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: billboardVertex, fragmentShader: sunFragment, transparent: true, depthWrite: false, fog: false,
      uniforms: {
        ...shared, uCentre: { value: new THREE.Vector3() }, uHalf: { value: SUN_RADIUS * SUN_CARD },
        uSunColour: { value: env.sunColor }, uRisen: { value: 1 }, uLow: { value: 0 }, uTime: envUniforms.uTime,
      },
    }),
    [shared],
  );
  const moon = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: billboardVertex, fragmentShader: moonFragment, transparent: true, depthWrite: false, fog: false,
      uniforms: {
        ...shared, uCentre: { value: new THREE.Vector3() }, uHalf: { value: MOON_RADIUS * MOON_CARD },
        uSunDir: { value: env.sunDir }, uFraction: { value: 0.5 }, uVisible: { value: 0 }, uNight: { value: 0 },
      },
    }),
    [shared],
  );
  const sunMesh = useRef<THREE.Mesh>(null);
  const moonMesh = useRef<THREE.Mesh>(null);

  useFrame(({ camera }) => {
    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    shared.uRight.value.copy(right);
    shared.uUp.value.copy(up);
    (sun.uniforms.uCentre.value as THREE.Vector3).copy(camera.position).addScaledVector(env.sunDir, DISTANCE);
    (moon.uniforms.uCentre.value as THREE.Vector3).copy(camera.position).addScaledVector(env.moonDir, DISTANCE);
    // set below the horizon (the sun's disc sinks behind it; a little allowance for its size)
    sun.uniforms.uRisen.value = smoothstep(-6, -1, env.sunAltDeg);
    sun.uniforms.uLow.value = 1 - smoothstep(2, 18, env.sunAltDeg);
    const moonAlt = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(env.moonDir.y, -1, 1)));
    moon.uniforms.uVisible.value = smoothstep(-4, 0, moonAlt) * (0.35 + 0.65 * env.night);
    moon.uniforms.uFraction.value = env.moonFraction;
    moon.uniforms.uNight.value = env.night;
    if (sunMesh.current) sunMesh.current.visible = sun.uniforms.uRisen.value > 0.002;
    if (moonMesh.current) moonMesh.current.visible = moon.uniforms.uVisible.value > 0.002;
  });

  return (
    <group name="sun-and-moon">
      <mesh ref={moonMesh} geometry={geometry} material={moon} frustumCulled={false} renderOrder={-4} name="moon" />
      <mesh ref={sunMesh} geometry={geometry} material={sun} frustumCulled={false} renderOrder={-3} name="sun" />
    </group>
  );
}
