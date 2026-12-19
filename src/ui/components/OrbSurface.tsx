import { memo, useLayoutEffect, useRef } from 'react';
import { noise } from './fieldTerrain';

const size = 208;
const relief = (u: number, v: number) => noise(u*9, v*9) + .38*noise(u*24, v*24);

// Shade a sphere once. Only the liquid's clipping boundary moves in combat.
export const OrbSurface = memo(function OrbSurface({ life }: { life: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const frame = ctx.createImageData(size, size);
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const x = (col + .5) * 2 / size - 1;
        const y = (row + .5) * 2 / size - 1;
        const z = Math.sqrt(Math.max(0, 1 - x*x - y*y));
        const u = x / (1 + z), v = y / (1 + z);
        const swirl = relief(u, v);
        // Project the height gradient along the incoming light direction.
        const bump = relief(u+.003, v+.006) - relief(u-.003, v-.006);
        const grain = noise(u*96, v*96) - .5;
        const vein = Math.abs(noise(u*22 + swirl*2, v*22 + swirl) - .5);
        const texture = .22*(swirl-.65) + .18*grain + .12*Math.max(0,1-vein*20);
        const light = Math.max(0, .84*z - .23*x - .43*y + bump*.33);
        // Light refracted through the base keeps a low fill visible.
        const bounce = Math.max(0, y) * z * .58;
        const glow = (light * light + bounce) * (1 + texture);
        const edge = (1-z)**2;
        const i = (row*size + col)*4;
        frame.data[i] = life ? 44 + 166*glow : 10 + 14*glow + 12*edge;
        frame.data[i+1] = life ? 6 + 17*glow + 20*texture : 18 + 116*glow;
        frame.data[i+2] = life ? 15 + 23*glow + 19*texture : 42 + 163*glow;
        frame.data[i+3] = 255;
      }
    }
    ctx.putImageData(frame, 0, 0);
  }, [life]);
  return <canvas ref={ref} width={size} height={size} aria-hidden />;
});
