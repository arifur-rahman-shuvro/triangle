export const dhaka = (iso: string) => new Date(iso).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
/** <input type="datetime-local"> value (read as Dhaka time) to ISO, or null when empty. */
export const fromDhakaInput = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? new Date(`${v}:00+06:00`).toISOString() : null);
export const toDhakaInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 6 * 3600e3).toISOString().slice(0, 16) : "");
