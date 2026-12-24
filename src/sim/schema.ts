// Reading saved state against a description of it (#110). Each saved shape is
// described once, field by field, from small readers that name the field they
// reject; TypeScript checks that an object's description names exactly its
// type's fields, so a new state field can't be forgotten in saves. Older saves
// that lack a field get its default, said once beside it.

export class SaveError extends Error {}

export function fail(message: string): never {
  throw new SaveError(message);
}

/** Reads one value, naming `field` if it's wrong. `parent` is the object it sits in, for fields that depend on another. */
export type Reader<T> = (value: unknown, field: string, parent?: Record<string, unknown>) => T;

export const object: Reader<Record<string, unknown>> = (value, field) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(`Part of the save is broken: ${field} is missing.`);
  return value as Record<string, unknown>;
};

export const array: Reader<unknown[]> = (value, field) => {
  if (!Array.isArray(value)) fail(`Part of the save is broken: ${field} is missing.`);
  return value;
};

export const finite: Reader<number> = (value, field) => {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`Part of the save is broken: ${field} isn't a number.`);
  return value;
};

/** A number not below zero. */
export const amount: Reader<number> = (value, field) => {
  const n = finite(value, field);
  if (n < 0) fail(`Part of the save is broken: ${field} is below zero.`);
  return n;
};

export const integer: Reader<number> = (value, field) => {
  const n = finite(value, field);
  if (!Number.isInteger(n)) fail(`Part of the save is broken: ${field} isn't a whole number.`);
  return n;
};

/** A whole number not below zero. */
export const wholeNumber: Reader<number> = (value, field) => {
  const n = integer(value, field);
  if (n < 0) fail(`Part of the save is broken: ${field} is below zero.`);
  return n;
};

export const boolean: Reader<boolean> = (value, field) => {
  if (typeof value !== "boolean") fail(`Part of the save is broken: ${field} isn't true or false.`);
  return value;
};

export const text: Reader<string> = (value, field) => (typeof value === "string" ? plain(value, field) : fail(`Part of the save is broken: ${field} isn't text.`));

/**
 * Text from a save is shown in the game's panels, so it may not carry markup
 * (#189): nothing the game writes has angle brackets, and a save someone
 * shared could otherwise inject elements or script.
 */
export function plain(value: string, field: string): string {
  if (/[<>]/.test(value)) fail(`Part of the save is broken: ${field} holds markup.`);
  return value;
}

/** A flag that's either there and true, or left out (#212): false reads as left out, anything else is broken. */
export const flag: Reader<true | undefined> = (value, field) =>
  value === undefined || value === false ? undefined : value === true ? true : fail(`Part of the save is broken: ${field} isn't yes or no.`);

/** One of a fixed set of words. */
export const oneOf =
  <T extends string>(...values: T[]): Reader<T> =>
  (value, field) =>
    values.includes(value as T) ? (value as T) : fail(`Part of the save is broken: ${field} isn't valid.`);

/** Whether a value names an entry of one of the game's tables. Its own entries only: `in` would also take "toString", which every object has. */
export const names = <K extends string>(table: Readonly<Record<K, unknown>>, value: unknown): value is K => typeof value === "string" && Object.hasOwn(table, value);

/** A list, each item read in turn as `field.i`. */
export const list =
  <T>(item: Reader<T>): Reader<T[]> =>
  (value, field) =>
    array(value, field).map((v, i) => item(v, `${field}.${i}`));

/** A record by key, each value read as `field.key`. */
export const recordOf =
  <T>(item: Reader<T>): Reader<Record<string, T>> =>
  (value, field) =>
    Object.fromEntries(Object.entries(object(value, field)).map(([k, v]) => [plain(k, `${field} (a name)`), item(v, `${field}.${k}`)]));

/** Null, or a value. */
export const nullable =
  <T>(read: Reader<T>): Reader<T | null> =>
  (value, field, parent) =>
    value === null ? null : read(value, field, parent);

/** Present or not: an absent field stays absent. */
export const optional =
  <T>(read: Reader<T>): Reader<T | undefined> =>
  (value, field, parent) =>
    value === undefined ? undefined : read(value, field, parent);

/** A field older saves don't have: when it's absent, `fallback`. */
export const absentAs =
  <T>(read: Reader<T>, fallback: () => T): Reader<T> =>
  (value, field, parent) =>
    value === undefined ? fallback() : read(value, field, parent);

/** A further check on what's been read: `problem` names what's wrong, or null when it's fine. */
export const checked =
  <T>(read: Reader<T>, problem: (value: T) => string | null): Reader<T> =>
  (value, field, parent) => {
    const v = read(value, field, parent);
    const why = problem(v);
    return why === null ? v : fail(`Part of the save is broken: ${field} ${why}.`);
  };

/** An object described field by field: every field of `T`, and no others. */
export type Fields<T> = { [K in keyof T]-?: Reader<T[K]> };

/** Reads an object by its description. A field read as undefined is left out, as a field that wasn't there. */
export const shape =
  <T>(fields: Fields<T>): Reader<T> =>
  (value, field) => {
    const o = object(value, field);
    const out: Record<string, unknown> = {};
    for (const [name, read] of Object.entries(fields) as [string, Reader<unknown>][]) {
      const v = read(o[name], `${field}.${name}`, o);
      if (v !== undefined) out[name] = v;
    }
    return out as T;
  };

/** A record whose values are read with their key (for readers that name the key themselves). */
export function record<T>(value: unknown, field: string, read: (v: unknown, key: string) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(object(value, field)).map(([k, v]) => [k, read(v, k)]));
}
