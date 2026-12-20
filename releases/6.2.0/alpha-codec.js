// The app uses arrays of arrays for two reusable schedules. On the wire each
// inner array has a single "items" field. This is specific to the two paths.
// Unrelated arrays, recipe components and fields named "items" stay intact.
const limits = {bytes: 1_000_000, depth: 20, fieldBytes: 1500};
const utf8 = new TextEncoder();
const map = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const named = value => typeof value === 'string' && value.trim().length > 0;
function requireValid(ok) {
  if (!ok) throw Object.assign(new Error('Unsupported planner data.'), {code: 'planner-invalid'});
}
function byteLength(value) {
  // Most planner keys and values are ASCII. Avoid a byte-array allocation
  // for every field when checking a full planner after an edit.
  if (!/[^\x00-\x7f]/.test(value)) return value.length;
  // Reject lone UTF-16 surrogates rather than silently replacing them in UTF-8.
  requireValid(!/[\uD800-\uDFFF]/u.test(value));
  return utf8.encode(value).length;
}
function ordinaryField(object, key) {
  const field = Object.getOwnPropertyDescriptor(object, key);
  requireValid(field?.enumerable && Object.hasOwn(field, 'value'));
  return field.value;
}
function dense(array) {
  requireValid(Array.isArray(array) && Reflect.ownKeys(array).length === array.length + 1);
}

// Convert only a template's rows. Reject partial wrappers, extra wrapper
// metadata and mixed formats. Otherwise a round trip could lose information.
function schedule(rows, field, encode) {
  dense(rows);
  const training = field === 'weeks';
  requireValid(training ? rows.length >= 1 && rows.length <= 12 : rows.length === 7);
  const converted = [];
  for (let i = 0; i < rows.length; i++) {
    const row = ordinaryField(rows, i);
    if (!encode) requireValid(map(row) && Reflect.ownKeys(row).length === 1);
    const items = encode ? row : ordinaryField(row, 'items');
    dense(items);
    requireValid(training ? items.length === 7 : items.length <= 20);
    for (let j = 0; j < items.length; j++) {
      const cell = ordinaryField(items, j);
      if (training && cell === null) continue;
      requireValid(map(cell));
      if (training) {
        const kind = ordinaryField(cell, 'kind');
        requireValid(kind === 'rest' || (kind === 'workout' && named(ordinaryField(cell, 'templateId'))));
      } else {
        requireValid(named(ordinaryField(cell, 'name')));
      }
    }
    converted.push(encode ? {items} : items);
  }
  return converted;
}

// Traverse the wire format in all modes so the depth and field path budgets
// include the wrappers. The "data" map is the first level of the document.
// Use a conservative storage estimate with room for the enclosing document,
// path and sync metadata. Firestore remains the final size check.
function convert(data, mode) {
  const reading = mode === 'decode';
  const ancestors = new Set();
  let bytes = 5; // data + terminator
  function add(n) {
    bytes += n;
    if (!reading && bytes > limits.bytes) {
      throw Object.assign(new Error('Planner is too large for one safe update.'), {code: 'planner-size'});
    }
  }
  function visit(value, depth, pathBytes, inArray = false, scheduleField = '') {
    if (value === null || typeof value === 'boolean') { add(1); return value; }
    if (typeof value === 'number') {
      requireValid(Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)));
      add(8);
      return value;
    }
    if (typeof value === 'string') { add(byteLength(value) + 1); return value; }
    const array = Array.isArray(value);
    requireValid(depth <= limits.depth && !ancestors.has(value) && (array ? !inArray : map(value)));
    ancestors.add(value);
    const result = array ? [] : {};
    if (array) {
      dense(value);
      add(8);
      for (let i = 0; i < value.length; i++) {
        result.push(visit(ordinaryField(value, i), depth + 1, pathBytes, true));
      }
    } else {
      add(32);
      for (const key of Reflect.ownKeys(value)) {
        requireValid(named(key) && !/^__[\s\S]*__$/.test(key) && key !== 'constructor' && key !== 'prototype');
        const size = byteLength(key);
        const quoted = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ? 0 : 2 + (key.match(/[\\`]/g)?.length || 0);
        const length = pathBytes + 1 + size + quoted;
        requireValid(length <= limits.fieldBytes);
        add(size + 1);
        let item = ordinaryField(value, key);
        let next = '';
        if (depth === 1) {
          next = key === 'trainingPrograms' ? 'weeks' : key === 'mealWeekPlans' ? 'days' : '';
          if (next) requireValid(map(item));
        } else if (depth === 2 && scheduleField) {
          next = scheduleField;
          requireValid(map(item) && Object.hasOwn(item, next));
          if (Object.hasOwn(item, 'id')) requireValid(ordinaryField(item, 'id') === key);
        }
        const rows = depth === 3 && key === scheduleField;
        if (rows && mode === 'encode') item = schedule(item, key, true);
        const copy = visit(item, depth + 1, length, false, next);
        result[key] = rows && mode !== 'encode' ? schedule(copy, key, false) : copy;
      }
    }
    ancestors.delete(value);
    return result;
  }
  requireValid(map(data));
  const result = visit(data, 1, 4);
  return {result, bytes};
}
export function decodePlanner(data) { return convert(data, 'decode').result; }
export function encodePlanner(data) { return convert(data, 'encode').result; }
export function validateWrite(data) { return convert(data, 'validate').bytes; }
