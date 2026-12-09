// Indian mobile numbers, normalised to +91XXXXXXXXXX (BR-65).
// "98450 12345", "+91 98450-12345", "09845012345", "919845012345" -> "+919845012345"
export function normalizePhone(input: string): string | null {
  let d = (input || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return `+91${d}`;
}
