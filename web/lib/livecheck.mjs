// The play view's view of how sure souldew is of what it reads in the running game (shared/live/features.mjs
// featureConfidence – "checked" in this very game, or "recognised, not checked yet") and what the session's self-check
// found (shared/live/selfcheck.mjs SelfCheck: a feature whose reads keep failing their checks is "unsure" – the play
// view says "not sure – please enter it by hand" instead of counting anything wrong). Kept out of web/views/play.mjs:
// the live loop hands each poll's reading over (see), the view shows confidence() (web/views/confidence.mjs).
import { featureConfidence, sessionConfidence } from '/shared/live/features.mjs';
import { SelfCheck, partyVerdict, battleOk, takeChecks } from '/shared/live/selfcheck.mjs';

let VERIFIED = null;
/** shared/data/verified.json (what was seen live, per game – scripts/build-verified.mjs), fetched once. */
export function verifiedTable() {
  VERIFIED ||= fetch('/shared/data/verified.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return VERIFIED;
}

export class LiveCheck {
  constructor() {
    this.self = new SelfCheck();
    this.base = null;
    this.verified = null;
    verifiedTable().then((v) => {
      this.verified = v;
      if (this.rom) this.setRom(...this.rom);
    });
  }

  /** The ROM's confidence (featureConfidence) – again once verified.json is there. */
  setRom(rd, addresses, opts = {}) {
    this.rom = [rd, addresses, opts];
    this.base = rd ? featureConfidence(rd, addresses, { ...opts, verified: this.verified }) : null;
  }

  /**
   * One poll: `res` = readLiveParty()'s answer, `state` the readers' state (the checks they left: selfcheck.mjs
   * noteCheck), `fight` = readLiveBattle(), `gen`. → { changed, status, why } (SelfCheck.changed – for the diagnostics).
   */
  see({ res, state, fight = null, gen = 0 }) {
    const c = takeChecks(state);
    this.self.see('party', partyVerdict(res, c));
    if (c?.location) this.self.see('location', c.location.ok ? { ok: true } : { ok: false, why: c.location.why });
    if (fight?.enemy) {
      const b = battleOk(fight, gen);
      this.self.see('battle', b.ok ? { ok: true } : { ok: false, why: b.why });
    }
    return this.self.changed();
  }

  /** Can the team read now be counted (not "unsure")? */
  partyOk() {
    return this.self.usable('party');
  }

  /** The session's confidence per feature (sessionConfidence), `live` = FeatureCheck.status(). */
  confidence(live = null) {
    return sessionConfidence(this.base, live, this.self.status());
  }

  /** Back to the start (resync, a reset). */
  reset() {
    this.self.reset();
  }
}
