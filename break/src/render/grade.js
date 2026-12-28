// Upgrade 12: colour grade (switch 'grade'). The last step of every frame, on every quality preset.
// Before: the district grade worked in scene light ahead of three's own AgX tone mapping: a contrast power round
// mid-grey, the shadow/highlight tints as plain multipliers, a 35 % vignette, and grain added in linear light,
// where a fixed ±1.2 % is a lot next to a dark value (the shadows got noisy) and nothing next to a bright one.
// Now, a film finish in the order a colourist works:
//  1. exposure, then a soft lens fall-off in scene light (a wide, gentle curve, at most ~20 % in the corners)
//  2. filmic tone mapping done here (the same AgX curve as before), so the look goes inside it, on AgX's log
//     encoding: the district's contrast round mid-grey, and the district's mood as a small colour shift that moves
//     the shadows one way and the highlights the other, luminance kept. On the log scale the contrast can't
//     clip: the curve's toe keeps the shadows' detail and its shoulder rolls the neon and the sun off softly.
//  3. saturation after the curve (luminance kept): AgX mutes colour a little, this gives a bit back
//  4. a film base (black 0.5 % up) and very light grain in display space, monochrome, strongest in the mid-tones and none in pure black or
//     white, so it never eats the detail at either end.
// The renderer's own tone mapping is turned off while this is on (it would run twice).
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, mat3, uv, screenUV, time, fract, rand, dot, mix, max, min, clamp, smoothstep, length, log2, pow } from 'three/tsl';
import { defineUp } from './upgrades.js';

let GFX = null;
export const U_GRADE = defineUp('grade', '12 · Colour grade', { desc: 'Filmic tone curve with the look inside it, mood colour shift, soft vignette, light grain', onChange: () => GFX?.buildPost() });

const LUMA = vec3(0.2126, 0.7152, 0.0722);
const SRGB_TO_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
const R2020_TO_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
const INSET = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
const OUTSET = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
const MIN_EV = -12.47393, MAX_EV = 4.026069, RANGE = MAX_EV - MIN_EV;
const PIVOT = (Math.log2(0.18) - MIN_EV) / RANGE; // mid-grey on the log scale (0.606)
const sigmoid = (x) => { const x2 = x.mul(x), x4 = x2.mul(x2); return x4.mul(x2).mul(15.5).sub(x4.mul(x).mul(40.14)).add(x4.mul(31.96)).sub(x2.mul(x).mul(6.868)).add(x2.mul(0.4298)).add(x.mul(0.1191)).sub(0.00232); };

// FX: the shared post uniforms (exposure, contrast, tints, saturation, vignette, hurt/power/flash, grain)
export function filmGrade(gfx, FX, col) {
  GFX = gfx;
  return Fn(() => {
    let c = col.rgb.mul(FX.exposure).max(0);
    // 1. lens fall-off, in scene light
    const d = length(uv().sub(0.5).mul(vec2(1.2, 1)));
    c = c.mul(float(1).sub(smoothstep(0.25, 1.1, d).mul(FX.vignette.mul(0.6))));
    // gameplay feedback stays as it was: hurt (red edges), power tint, flash
    const vig = smoothstep(0.35, 0.95, d);
    c = mix(c, c.mul(vec3(1.6, 0.35, 0.3)).add(vec3(0.12, 0, 0)), vig.mul(FX.hurt));
    c = mix(c, c.add(FX.powerCol.mul(0.35)), vig.mul(FX.power));
    c = c.add(vec3(FX.flash));
    // 2. AgX with the look inside, on its log scale
    let x = INSET.mul(SRGB_TO_2020.mul(c)).max(1e-10);
    x = log2(x).sub(MIN_EV).div(RANGE).toVar();
    const xl = dot(x, LUMA);
    // the mood: shadows toward the district's shadow tint, highlights toward its highlight tint, each shift
    // with its own brightness taken out (so it moves colour, not exposure). Tints of ±12 % come to ±0.16 stop.
    const tilt = (t) => { const l = log2(t); return l.sub(dot(l, LUMA)).div(RANGE); };
    const ws = float(1).sub(smoothstep(0.3, PIVOT + 0.04, xl)), wh = smoothstep(PIVOT, 0.86, xl);
    x.addAssign(tilt(FX.shadowTint).mul(ws).add(tilt(FX.highTint).mul(wh)));
    // contrast round mid-grey, the district's own amount: on the log scale, before the curve, so it can't clip
    const k = FX.contrast;
    x.assign(clamp(x.sub(PIVOT).mul(k).add(PIVOT), 0, 1));
    let y = pow(max(vec3(0), OUTSET.mul(sigmoid(x))), vec3(2.2));
    y = clamp(R2020_TO_SRGB.mul(y), 0, 1);
    // 3. saturation after the curve (district x health), luminance kept
    const ly = dot(y, LUMA);
    y = max(mix(vec3(ly), y, FX.sat.mul(FX.gradeSat).mul(1.12)), 0);
    // 4. grain in display space: mono, mid-tones only, very light
    // a film base: the deepest black sits half a percent up, so detail in it still reads
    const g = pow(y, vec3(1 / 2.2)).mul(0.995).add(0.005), L = dot(g, LUMA);
    const n = rand(screenUV.add(fract(time.mul(7.13)))).sub(0.5).mul(FX.grain.mul(0.45)).mul(L.mul(float(1).sub(L)).mul(4));
    return vec4(pow(clamp(g.add(n), 0, 1), vec3(2.2)), 1);
  })();
}
