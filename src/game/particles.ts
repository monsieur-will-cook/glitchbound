export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravityScale: number;
  shape: 'square' | 'circle' | 'line';
}

/**
 * Zero-GC fixed-capacity pooled particle ring buffer optimized for mid-range mobile GPUs.
 */
export class ParticlePool {
  public readonly items: Particle[];
  private cursor = 0;
  private maxActive: number;

  constructor(capacity = 220) {
    this.maxActive = capacity;
    this.items = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#38bdf8',
        gravityScale: 0,
        shape: 'square',
      };
    }
  }

  public setPerformanceMode(perf: boolean): void {
    this.maxActive = perf ? 95 : this.items.length;
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravityScale = 0,
    shape: 'square' | 'circle' | 'line' = 'square'
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxActive;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.gravityScale = gravityScale;
    p.shape = shape;
  }

  public burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin = 40,
    speedMax = 180,
    gravityScale = 0.2,
    shape: 'square' | 'circle' | 'line' = 'square'
  ): void {
    const scaledCount = this.maxActive < this.items.length ? Math.max(3, Math.floor(count * 0.55)) : count;
    for (let i = 0; i < scaledCount; i++) {
      const ang = (Math.PI * 2 * i) / scaledCount + (Math.random() - 0.5) * 0.6;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      this.spawn(
        x + (Math.random() - 0.5) * 8,
        y + (Math.random() - 0.5) * 8,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        2 + Math.random() * 3.5,
        0.25 + Math.random() * 0.42,
        color,
        gravityScale,
        shape
      );
    }
  }

  public update(dt: number): void {
    const limit = this.items.length;
    for (let i = 0; i < limit; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravityScale * 680 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(1, dt * 1.4);
    }
  }
}
