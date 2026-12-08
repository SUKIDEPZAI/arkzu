import { PLAYER } from '../core/Config.js';

const EXHAUST_RECOVER = 25; // stamina needed before sprinting is allowed again after running dry
const REGEN_DELAY = 6; // seconds without damage before health regenerates
const REGEN_PER_SECOND = 1.5;

/**
 * Vital stats. Phase 1 implements Health and Stamina; Hunger, Thirst, Oxygen,
 * Weight and Temperature (Phase 4+) are added here as further fields with the
 * same update()/serialize() contract.
 */
export class PlayerStats {
  constructor() {
    this.maxHealth = PLAYER.maxHealth;
    this.maxStamina = PLAYER.maxStamina;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.exhausted = false;
    this.dead = false;
    this._sinceDamage = 0;
  }

  /** @returns {number} damage actually applied */
  damage(amount) {
    if (this.dead || amount <= 0) return 0;
    const applied = Math.min(this.health, amount);
    this.health -= applied;
    this._sinceDamage = 0;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
    }
    return applied;
  }

  heal(amount) {
    if (this.dead) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  canSprint() {
    return !this.exhausted && this.stamina > PLAYER.staminaMinToSprint;
  }

  /**
   * @param {number} dt seconds
   * @param {boolean} sprinting whether the player is sprinting this step
   */
  update(dt, sprinting) {
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrain * dt);
      if (this.stamina <= 0) this.exhausted = true;
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + PLAYER.staminaRegen * dt);
      if (this.exhausted && this.stamina >= EXHAUST_RECOVER) this.exhausted = false;
    }
    this._sinceDamage += dt;
    if (!this.dead && this.health < this.maxHealth && this._sinceDamage > REGEN_DELAY) {
      this.heal(REGEN_PER_SECOND * dt);
    }
  }

  reset() {
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.exhausted = false;
    this.dead = false;
    this._sinceDamage = 0;
  }

  serialize() {
    return { health: this.health, stamina: this.stamina };
  }

  restore(data) {
    if (!data) return;
    if (Number.isFinite(data.health)) this.health = Math.min(this.maxHealth, Math.max(1, data.health));
    if (Number.isFinite(data.stamina)) this.stamina = Math.min(this.maxStamina, Math.max(0, data.stamina));
  }
}
