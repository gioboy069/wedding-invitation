const SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v", "junior", "senior"]);

export function trimNamePart(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function normalizeGuestName(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\bde\s+la\b/g, "dela")
    .replace(/\bde\s+los\b/g, "delos")
    .replace(/\bde\s+las\b/g, "delas")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatPersonName(firstName, surname) {
  const first = trimNamePart(firstName);
  const last = trimNamePart(surname);
  if (last && first) return `${last}, ${first}`;
  return last || first;
}

export function parsePersonName(value, fallbackFirst, fallbackSurname) {
  let firstName = trimNamePart(fallbackFirst);
  let surname = trimNamePart(fallbackSurname);
  const raw = trimNamePart(value);
  if (!firstName && !surname && raw) {
    if (raw.includes(",")) {
      const comma = raw.indexOf(",");
      surname = trimNamePart(raw.slice(0, comma));
      firstName = trimNamePart(raw.slice(comma + 1));
    } else {
      const parts = raw.split(" ").filter(Boolean);
      if (parts.length === 1) firstName = parts[0];
      else {
        surname = parts[parts.length - 1];
        firstName = parts.slice(0, -1).join(" ");
      }
    }
  }
  return {
    firstName,
    surname,
    name: formatPersonName(firstName, surname) || raw,
  };
}

export function hydratePerson(record) {
  const rec = record && typeof record === "object" ? record : {};
  return { ...rec, ...parsePersonName(rec.name, rec.firstName, rec.surname) };
}

export function nameKey(personOrString) {
  const parsed = typeof personOrString === "string"
    ? parsePersonName(personOrString)
    : parsePersonName(personOrString?.name, personOrString?.firstName, personOrString?.surname);
  const tokens = normalizeGuestName(`${parsed.firstName} ${parsed.surname}`)
    .split(" ")
    .filter((token) => token && !SUFFIXES.has(token));
  return [...new Set(tokens)].sort().join(" ");
}

export function namesMatch(a, b) {
  const ka = nameKey(a);
  const kb = nameKey(b);
  return Boolean(ka && kb && ka === kb);
}
