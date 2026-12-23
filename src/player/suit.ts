import { clamp } from '../core/math';

export type Ability = 'scanner' | 'shield' | 'cloak';

export const SUIT = {
  energy: 100, integrity: 100,
  regen: 11, regenDelay: 1.1,
  scannerCost: 14, scannerTime: 7, scannerCooldown: 3,
  shieldDrain: 9, shieldHit: 0.55, shieldCooldown: 1.6,
  cloakDrain: 12.5, cloakCooldown: 4,
  healDelay: 5, healRate: 16,
};

/** Energy, health and the three abilities. No rendering or input in here, so it can be tested alone. */
export class Suit {
  online = false;
  energy = SUIT.energy;
  integrity = SUIT.integrity;
  scan = 0;
  shield = false;
  cloak = false;
  cooldown: Record<Ability, number> = { scanner: 0, shield: 0, cloak: 0 };
  private idle = 0;
  private unhurt = 99;
  onChange: (ability: Ability, on: boolean, reason: 'used' | 'empty' | 'broken' | 'refused') => void = () => {};

  reset() {
    this.energy = SUIT.energy; this.integrity = SUIT.integrity; this.scan = 0; this.shield = this.cloak = false;
    this.cooldown = { scanner: 0, shield: 0, cloak: 0 }; this.idle = 0; this.unhurt = 99;
  }

  private spend(n: number) { this.energy = Math.max(0, this.energy - n); this.idle = 0; }

  toggle(a: Ability): boolean {
    if (!this.online) return false;
    if (a !== 'scanner' && this[a]) { this.end(a, 'used'); return true; }
    if (this.cooldown[a] > 0 || this.energy < SUIT.scannerCost) { this.onChange(a, false, 'refused'); return false; }
    if (a === 'scanner') {
      this.spend(SUIT.scannerCost);
      this.scan = SUIT.scannerTime;
      this.cooldown.scanner = SUIT.scannerTime + SUIT.scannerCooldown;
    } else {
      // Both bend the same field around the suit, so only one runs at a time.
      const other = a === 'shield' ? 'cloak' : 'shield';
      if (this[other]) this.end(other, 'used');
      this[a] = true;
    }
    this.onChange(a, true, 'used');
    return true;
  }

  private end(a: 'shield' | 'cloak', reason: 'used' | 'empty' | 'broken') {
    this[a] = false;
    this.cooldown[a] = a === 'shield' ? SUIT.shieldCooldown : SUIT.cloakCooldown;
    this.onChange(a, false, reason);
  }

  /** Firing gives the position away. */
  breakCloak() { if (this.cloak) this.end('cloak', 'broken'); }

  /** Returns what got through to the armour. */
  damage(amount: number): number {
    let left = amount;
    if (this.shield) {
      const soak = Math.min(left, this.energy / SUIT.shieldHit);
      this.spend(soak * SUIT.shieldHit);
      left -= soak;
      if (this.energy <= 0.01) this.end('shield', 'empty');
    }
    if (left > 0) { this.integrity = Math.max(0, this.integrity - left); this.unhurt = 0; }
    return left;
  }

  heal(n: number) { this.integrity = clamp(this.integrity + n, 0, SUIT.integrity); }

  update(dt: number) {
    for (const a of ['scanner', 'shield', 'cloak'] as const) this.cooldown[a] = Math.max(0, this.cooldown[a] - dt);
    this.scan = Math.max(0, this.scan - dt);
    if (this.shield) { this.spend(SUIT.shieldDrain * dt); if (this.energy <= 0) this.end('shield', 'empty'); }
    if (this.cloak) { this.spend(SUIT.cloakDrain * dt); if (this.energy <= 0) this.end('cloak', 'empty'); }
    this.idle += dt; this.unhurt += dt;
    if (this.idle > SUIT.regenDelay) this.energy = Math.min(SUIT.energy, this.energy + SUIT.regen * dt);
    if (this.unhurt > SUIT.healDelay && this.integrity > 0) this.heal(SUIT.healRate * dt);
  }
}
