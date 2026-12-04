/* Tiny JSON Schema subset validator (draft 2020-12 keywords used by the pack schema).
   Supports: type (incl. arrays and "integer"), required, properties, additionalProperties (schema or false),
   items, enum, const, pattern, minLength, maxLength, minimum, maximum, minItems, maxItems, local $ref (#/$defs/...).
   Works in the browser (window.PBValidate) and in Node (module.exports). No dependencies. */
(function (root) {
  "use strict";

  function typeOf(v) {
    if (v === null) return "null";
    if (Array.isArray(v)) return "array";
    if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
    return typeof v;
  }

  function typeMatches(want, v) {
    var t = typeOf(v);
    if (want === "number") return t === "number" || t === "integer";
    return want === t;
  }

  function resolve(rootSchema, ref) {
    if (ref.indexOf("#/") !== 0) throw new Error("only local $ref supported: " + ref);
    return ref.slice(2).split("/").reduce(function (node, key) { return node && node[key]; }, rootSchema);
  }

  function validate(schema, data, opts) {
    var errors = [];
    var max = (opts && opts.maxErrors) || 50;

    function walk(s, v, path) {
      if (errors.length >= max || !s || s === true) return;
      if (s.$ref) { walk(resolve(schema, s.$ref), v, path); return; }
      if (s.type) {
        var types = Array.isArray(s.type) ? s.type : [s.type];
        if (!types.some(function (t) { return typeMatches(t, v); })) {
          errors.push(path + ": expected " + types.join("|") + ", got " + typeOf(v));
          return;
        }
      }
      if (s.enum && !s.enum.some(function (e) { return e === v; })) {
        errors.push(path + ": " + JSON.stringify(v) + " not in " + JSON.stringify(s.enum));
      }
      if ("const" in s && s.const !== v) errors.push(path + ": expected const " + JSON.stringify(s.const));
      var t = typeOf(v);
      if (t === "string" && s.pattern && !new RegExp(s.pattern).test(v)) {
        errors.push(path + ": " + JSON.stringify(v) + " does not match " + s.pattern);
      }
      if (t === "string" && typeof s.maxLength === "number" && v.length > s.maxLength) errors.push(path + ": longer than " + s.maxLength + " characters (" + v.length + ")");
      if (t === "string" && typeof s.minLength === "number" && v.length < s.minLength) errors.push(path + ": shorter than " + s.minLength + " characters");
      if ((t === "number" || t === "integer")) {
        if (typeof s.minimum === "number" && v < s.minimum) errors.push(path + ": below minimum " + s.minimum);
        if (typeof s.maximum === "number" && v > s.maximum) errors.push(path + ": above maximum " + s.maximum);
      }
      if (t === "array") {
        if (typeof s.minItems === "number" && v.length < s.minItems) errors.push(path + ": fewer than " + s.minItems + " items");
        if (typeof s.maxItems === "number" && v.length > s.maxItems) errors.push(path + ": more than " + s.maxItems + " items");
        if (s.items) v.forEach(function (item, i) { walk(s.items, item, path + "[" + i + "]"); });
      }
      if (t === "object") {
        (s.required || []).forEach(function (k) {
          if (!(k in v)) errors.push(path + ": missing required '" + k + "'");
        });
        var props = s.properties || {};
        Object.keys(v).forEach(function (k) {
          if (props[k]) walk(props[k], v[k], path + "." + k);
          else if (s.additionalProperties === false) errors.push(path + ": unexpected property '" + k + "'");
          else if (s.additionalProperties && typeof s.additionalProperties === "object") walk(s.additionalProperties, v[k], path + "." + k);
        });
      }
    }

    walk(schema, data, "$");
    return { valid: errors.length === 0, errors: errors };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { validate: validate };
  else root.PBValidate = validate;
})(typeof window !== "undefined" ? window : this);
