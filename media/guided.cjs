// Substitutions are complete Python literals, never expressions or fragments of a quoted string.
function literal(value, depth = 0) {
  if (depth > 8) throw Error('Use at most eight array dimensions.');
  if (Array.isArray(value)) return '[' + value.map((item) => literal(item, depth + 1)).join(', ') + ']';
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)))
    return String(value);
  throw Error('Use numbers, strings, booleans, null or nested arrays.');
}

function generate({ template, inputs }, values = {}) {
  if (typeof template !== 'string' || !Array.isArray(inputs) || !inputs.length)
    throw Error('Invalid playground.');
  const fields = new Map();
  for (const field of inputs) {
    const { name, type, label, options } = field;
    if (!/^[a-zA-Z_]\w*$/.test(name) || !label || fields.has(name) || !template.includes('{{' + name + '}}'))
      throw Error('Invalid field ' + name);
    const value = Object.hasOwn(values, name) ? values[name] : field.default;
    const valid =
      type === 'array'
        ? Array.isArray(value)
        : type === 'select'
          ? Array.isArray(options) && options.includes(value)
          : type === 'integer'
            ? Number.isSafeInteger(value)
            : ['boolean', 'number', 'string'].includes(type) && typeof value === type;
    if (!valid) throw Error('Check ' + label + '.');
    fields.set(name, literal(value));
  }
  // Escape template-language expressions such as Jinja's {{ name }} with a backslash.
  return template.replace(/(\\)?\{\{(.*?)\}\}/g, (match, escaped, key) => {
    if (escaped) return match.slice(1);
    if (!fields.has(key)) throw Error('Unknown field ' + key);
    return fields.get(key);
  });
}
module.exports = { generate, literal };
