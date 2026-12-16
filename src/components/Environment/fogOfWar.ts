import * as THREE from 'three';
import { surroundings } from '../../data/geography/surroundings';
import { env } from './environment';

const f = surroundings.frontier;

/**
 * Shared uniforms of the "fog of war": beyond the clear ellipse round the campus, the scenery
 * fades into the sky's haze colour, like an area of a game map that has not been unlocked (D28).
 */
export const fogOfWarUniforms = {
  uFowCentre: { value: new THREE.Vector2(f.centre[0], f.centre[1]) },
  uFowRadii: { value: new THREE.Vector2(f.radii[0], f.radii[1]) },
  uFowRange: { value: new THREE.Vector2(f.clear, f.fogged) },
  /** the same Color object the sky and scene fog use, so it follows the time of day */
  uFowColour: { value: env.fog },
};

/** Patch a built-in material so it fades into the frontier haze (instanced meshes too). */
export function withFogOfWar<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, fogOfWarUniforms);
    s.vertexShader = 'varying vec2 vFowXZ;\n' + s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n#ifdef USE_INSTANCING\n  vFowXZ = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;\n#else\n  vFowXZ = (modelMatrix * vec4(transformed, 1.0)).xz;\n#endif',
    );
    s.fragmentShader =
      'uniform vec2 uFowCentre;\nuniform vec2 uFowRadii;\nuniform vec2 uFowRange;\nuniform vec3 uFowColour;\nvarying vec2 vFowXZ;\n' +
      s.fragmentShader.replace(
        '#include <fog_fragment>',
        'float fowR = length((vFowXZ - uFowCentre) / uFowRadii);\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFowColour, smoothstep(uFowRange.x, uFowRange.y, fowR));\n#include <fog_fragment>',
      );
  };
  m.customProgramCacheKey = () => 'fog-of-war';
  return m;
}
