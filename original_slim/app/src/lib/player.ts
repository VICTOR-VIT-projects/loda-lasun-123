import { SPAWN } from './venue';
import { nearestFree } from './grid';

const [sx, sz] = nearestFree(SPAWN.x, SPAWN.z);

export const player = { x: sx, z: sz, yaw: SPAWN.yaw, pitch: 0, speed: 0, stamina: 1, sprinting: false, turnTarget: null as number | null };
export const keys = new Set<string>();
export const joy = { x: 0, y: 0 };

export const headingDeg = () => (((-player.yaw * 180) / Math.PI) % 360 + 360) % 360;

export const yawToward = (dx: number, dz: number) => Math.atan2(-dx, -dz);

export const relAngle = (dx: number, dz: number) => {
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  return (Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz) * 180) / Math.PI;
};

const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compassName = (deg: number) => names[Math.round(deg / 45) % 8];

export function lockPointer() {
  const el = document.querySelector('canvas');
  if (!el) return;
  try {
    const r = (el as HTMLCanvasElement).requestPointerLock() as unknown as Promise<void> | undefined;
    if (r && typeof r.catch === 'function') r.catch(() => {});
  } catch {}
}

export function unlockPointer() {
  if (document.pointerLockElement) document.exitPointerLock();
}
