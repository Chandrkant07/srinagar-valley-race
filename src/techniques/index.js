// The switches, in the order they were asked for. Fx (src/fx.js) turns the active ids into shaders, lights and passes.
export default [
  ['noise', 'Procedural noise'],      // noise.js, path.js, surface.js
  ['normal', 'Normal maps'],          // tracks.js, noise.js
  ['roughness', 'Roughness map'],     // kit.js (per part), surface.js (ice)
  ['ao', 'Ambient occlusion'],        // contact.js, surface.js
  ['sky', 'HDRI sky'],                // sky.js
  ['shadows', 'Soft shadows'],        // sun.js, surface.js
  ['lake', 'Planar reflection'],      // lake.js
  ['sss', 'Subsurface scattering'],   // surface.js
  ['particles', 'Particles'],         // particles.js
  ['volumetric', 'Volumetric light'], // post.js
  ['motionblur', 'Motion blur'],      // post.js
  ['grade', 'Color grade'],           // post.js
].map(([id, label]) => ({ id, label, enable: ctx => ctx.fx.set(id, true), disable: ctx => ctx.fx.set(id, false) }));
