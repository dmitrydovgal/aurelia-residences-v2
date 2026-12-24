/** three quality tiers; `auto` picks one from the hardware and the frame-time governor in Engine.js fine-tunes the resolution */
export const TIERS = {
  high: { name: 'high', samples: 4, maxDpr: 2, minScale: 0.62, shadow: 4096, interiorShadow: 2048, mirror: 0.5, water: 0.5, trees: 1, city: 1, clouds: 0.5 },
  medium: { name: 'medium', samples: 4, maxDpr: 1.5, minScale: 0.6, shadow: 2048, interiorShadow: 2048, mirror: 0.4, water: 0.4, trees: 0.7, city: 1, clouds: 0.35 },
  low: { name: 'low', samples: 2, maxDpr: 1.25, minScale: 0.6, shadow: 2048, interiorShadow: 1024, mirror: 0, water: 0, trees: 0.45, city: 0.8, clouds: 0 },
};

export function pickTier(gl) {
  const q = new URLSearchParams(location.search).get('q');
  if (TIERS[q]) return TIERS[q];
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  if (phone || /swiftshader|llvmpipe|basic render/i.test(gpu)) return TIERS.low;
  if (/intel|mali|adreno|powervr|apple gpu/i.test(gpu) && !/apple m\d|arc/i.test(gpu)) return TIERS.medium;
  return TIERS.high;
}
