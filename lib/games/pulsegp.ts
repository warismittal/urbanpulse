/**
 * Pulse GP basics shared by the 3D racer and the Game Zone's live screens: the number of laps,
 * the rival drivers, lap-time formatting and your saved record (best lap, wins, races).
 * Kept apart from the racer itself so the city can show them without loading the game.
 */
export const LAPS = 3;

export const RIVALS = [
  { name: "Kabir", color: "#1f5fbf", rim: "#d9d9d9", stripe: "#f6f6f2" },
  { name: "Meera", color: "#e85d9a", rim: "#2a2a2c", stripe: "#1d1f22" },
  { name: "Arjun", color: "#2f8f5b", rim: "#b08a52", stripe: "#141518" },
  { name: "Zoya", color: "#f2c230", rim: "#2a2a2c", stripe: "#141518" },
  { name: "Rohan", color: "#7a3fa0", rim: "#d9d9d9", stripe: "#f2c230" },
];

export interface RaceRecord {
  best: number;
  wins: number;
  races: number;
}
const RECORD_KEY = "urbanpulse:pulsegp";
/** Each circuit keeps its own record (Pulse GP under the original key). */
const key = (track?: string) => (!track || track === "pulse" ? RECORD_KEY : `${RECORD_KEY}:${track}`);
export function loadRecord(track?: string): RaceRecord {
  try {
    const r = JSON.parse(localStorage.getItem(key(track)) || "{}");
    return { best: Number(r.best) || 0, wins: Number(r.wins) || 0, races: Number(r.races) || 0 };
  } catch {
    return { best: 0, wins: 0, races: 0 };
  }
}
export function saveRecord(r: RaceRecord, track?: string) {
  try {
    localStorage.setItem(key(track), JSON.stringify(r));
  } catch {
    /* storage unavailable */
  }
}

/** m:ss.mmm */
export function formatTime(t: number) {
  if (!t || !Number.isFinite(t)) return "--:--.---";
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}
