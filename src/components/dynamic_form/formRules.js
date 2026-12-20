import dayjs from 'dayjs';

/**
 * Checks whether a form value is considered empty.
 * IMPORTANT: 0 and false are valid non-empty values.
 */
export const isEmptyValue = value => {
  if (value === null || value === undefined || value === '') {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
};

/**
 * Normalizes a value for loose comparison while keeping empty distinct from 0.
 */
const normalizeComparable = val => {
  if (val === null || val === undefined || val === '') {
    return null;
  }
  if (typeof val === 'boolean') {
    return val ? '1' : '0';
  }
  return String(val).trim();
};

/**
 * Evaluates a `show_when` or `required_when` condition against form values.
 * Supports leaf comparisons (=, ==, !=, in, not_in, >, >=, <, <=)
 * `value_field` compares against another field instead of a fixed value.
 * Also supports compound { all: [...] } and { any: [...] } rules.
 */
export const evaluateCondition = (rule, values = {}) => {
  if (!rule) {
    return true;
  }
  if (Array.isArray(rule)) {
    return rule.every(r => evaluateCondition(r, values));
  }
  if (typeof rule !== 'object') {
    return Boolean(rule);
  }

  if (Array.isArray(rule.all)) {
    return rule.all.every(r => evaluateCondition(r, values));
  }
  if (Array.isArray(rule.any)) {
    return rule.any.some(r => evaluateCondition(r, values));
  }

  const { field, operator = '=' } = rule;
  const value = rule.value_field ? values[rule.value_field] : rule.value;
  if (!field) {
    return true;
  }

  const rawCurrent = values[field];
  const current = normalizeComparable(rawCurrent);

  switch (operator) {
    case '=':
    case '==':
    case 'equals': {
      const target = normalizeComparable(value);
      return current === target;
    }
    case '!=':
    case '!==':
    case 'not_equals': {
      const target = normalizeComparable(value);
      return current !== target;
    }
    case 'in': {
      if (current === null) {
        return false;
      }
      const list = Array.isArray(value) ? value : [value];
      return list.map(normalizeComparable).includes(current);
    }
    case 'not_in': {
      const list = Array.isArray(value) ? value : [value];
      return !list.map(normalizeComparable).includes(current);
    }
    case '>':
      return current !== null && Number(current) > Number(value);
    case '>=':
      return current !== null && Number(current) >= Number(value);
    case '<':
      return current !== null && Number(current) < Number(value);
    case '<=':
      return current !== null && Number(current) <= Number(value);
    case 'filled':
    case 'not_empty':
      return !isEmptyValue(rawCurrent);
    case 'empty':
      return isEmptyValue(rawCurrent);
    default:
      return true;
  }
};

/**
 * Normalizes API responses from Building, Household, and Water & Sewer endpoints
 * into a flat ordered list of `{ type: 'section', ... }` and `{ type: 'field', ... }`.
 */
export const normalizeFormEntries = rawResponse => {
  const rawList =
    rawResponse?.form_fields ||
    rawResponse?.data?.form_fields ||
    (Array.isArray(rawResponse) ? rawResponse : []);

  if (!Array.isArray(rawList)) {
    return [];
  }

  const entries = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      return;
    }
    // Grouped format (e.g. Building Form: { group, group_key, fields: [...] })
    if (Array.isArray(item.fields)) {
      if (item.group || item.section_title) {
        entries.push({
          ...item,
          type: 'section',
          section_title: item.section_title || item.group,
          key: `section_${item.group_key || idx}`,
        });
      }
      item.fields.forEach((field, fIdx) => {
        if (field && field.name) {
          entries.push({
            ...field,
            type: 'field',
            // A group's condition also applies to every field inside it
            ...(item.show_when && {
              show_when: field.show_when
                ? { all: [item.show_when, field.show_when] }
                : item.show_when,
            }),
            group: field.group || item.group,
            group_key: field.group_key || item.group_key,
            key: `field_${field.name}_${fIdx}`,
          });
        }
      });
      return;
    }

    // Section heading entry
    if (item.section_title && !item.name) {
      entries.push({
        ...item,
        type: 'section',
        key: `section_${item.group_key || idx}_${item.section_title}`,
      });
      return;
    }

    // Standard field entry
    if (item.name) {
      entries.push({
        ...item,
        type: 'field',
        key: `field_${item.name}`,
      });
    }
  });

  return entries;
};

/**
 * Filters a field's `options` array based on option-level `show_when` rules.
 */
export const getVisibleOptions = (field, values = {}) => {
  const options = Array.isArray(field?.options) ? field.options : [];
  return options.filter(opt => {
    if (!opt || typeof opt !== 'object') {
      return false;
    }
    if (opt.show_when) {
      return evaluateCondition(opt.show_when, values);
    }
    return true;
  });
};

/**
 * Initializes form values from normalized entries.
 */
export const initializeFormValues = (entries, existingValues = {}) => {
  const values = { ...existingValues };
  entries.forEach(entry => {
    if (entry.type !== 'field') {
      return;
    }
    if (entry.value !== undefined) {
      values[entry.name] = entry.value;
    } else if (!(entry.name in values)) {
      values[entry.name] = entry.input_type === 'checkbox' ? [] : null;
    }
  });
  return runDerivedUpdates(entries, values, null, {});
};

/**
 * Computes `volume_containment` when dimension fields change.
 * Keeps volume editable when user edits volume directly.
 */
const computeCalculatedValue = (field, values, changedFieldName) => {
  const calc = field.calculate_from;
  if (!calc) {
    return undefined;
  }

  // Determine source dimension fields
  const rectFields = ['tank_length', 'tank_width', 'tank_depth'];
  const cylFields = ['pit_diameter', 'pit_depth'];

  let watchedFields = [];
  if (Array.isArray(calc)) {
    watchedFields = calc;
  } else if (typeof calc === 'object') {
    Object.values(calc).forEach(v => {
      if (Array.isArray(v)) {
        watchedFields.push(...v);
      } else if (typeof v === 'string') {
        watchedFields.push(v);
      }
    });
  }
  const allDimFields = new Set([...watchedFields, ...rectFields, ...cylFields]);

  // Only recalculate when one of the source fields was modified
  if (changedFieldName && !allDimFields.has(changedFieldName)) {
    return undefined;
  }

  const pDiam = Number(values.pit_diameter);
  const pDepth = Number(values.pit_depth);
  const tLen = Number(values.tank_length);
  const tWid = Number(values.tank_width);
  const tDepth = Number(values.tank_depth);

  // Cylindrical pit: pi * (d/2)^2 * depth
  if (
    !isEmptyValue(values.pit_diameter) &&
    !isEmptyValue(values.pit_depth) &&
    pDiam > 0 &&
    pDepth > 0
  ) {
    const vol = Math.PI * Math.pow(pDiam / 2, 2) * pDepth;
    return Number(vol.toFixed(2));
  }

  // Rectangular tank/pit: length * width * depth
  if (
    !isEmptyValue(values.tank_length) &&
    !isEmptyValue(values.tank_width) &&
    !isEmptyValue(values.tank_depth) &&
    tLen > 0 &&
    tWid > 0 &&
    tDepth > 0
  ) {
    const vol = tLen * tWid * tDepth;
    return Number(vol.toFixed(2));
  }

  return undefined;
};

/**
 * Runs visibility, default_when_visible, clear_when_hidden, option pruning,
 * sum_of, and calculate_from updates until values stabilize.
 */
export const runDerivedUpdates = (
  entries,
  initialValues,
  changedFieldName = null,
  prevVisibilityMap = {},
) => {
  const values = { ...initialValues };
  const fields = entries.filter(e => e.type === 'field');

  for (let pass = 0; pass < 4; pass++) {
    let changed = false;

    for (const field of fields) {
      const visible = evaluateCondition(field.show_when, values);
      const wasVisible = prevVisibilityMap[field.name];

      if (!visible) {
        const shouldClear =
          field.clear_when_hidden === true ||
          (field.clear_when_hidden !== false && Boolean(field.show_when));
        if (shouldClear && !isEmptyValue(values[field.name])) {
          values[field.name] = field.input_type === 'checkbox' ? [] : null;
          changed = true;
        }
        continue;
      }

      // Apply default_when_visible when transitioning from hidden or empty
      if (
        visible &&
        field.default_when_visible !== undefined &&
        isEmptyValue(values[field.name]) &&
        (wasVisible === false || pass > 0 || changedFieldName !== field.name)
      ) {
        values[field.name] = field.default_when_visible;
        changed = true;
      }

      // Prune selection if option-level show_when hides the currently selected option
      if (
        (field.input_type === 'select' || field.input_type === 'option') &&
        Array.isArray(field.options) &&
        field.options.some(o => o && o.show_when) &&
        !isEmptyValue(values[field.name])
      ) {
        const visibleOpts = getVisibleOptions(field, values);
        const curNorm = normalizeComparable(values[field.name]);
        const stillValid = visibleOpts.some(
          o => normalizeComparable(o.value) === curNorm,
        );
        if (!stillValid) {
          values[field.name] = null;
          changed = true;
        }
      }

      // sum_of (e.g., total_population = male_population + female_population)
      if (Array.isArray(field.sum_of) && field.sum_of.length > 0) {
        const sum = field.sum_of.reduce((acc, srcName) => {
          const n = Number(values[srcName]);
          return acc + (Number.isFinite(n) ? n : 0);
        }, 0);
        if (values[field.name] !== sum) {
          values[field.name] = sum;
          changed = true;
        }
      }

      // calculate_from (e.g., volume_containment)
      if (field.calculate_from && changedFieldName && changedFieldName !== field.name) {
        const computed = computeCalculatedValue(field, values, changedFieldName);
        if (computed !== undefined && values[field.name] !== computed) {
          values[field.name] = computed;
          changed = true;
        }
      }
    }

    if (!changed) {
      break;
    }
  }

  return values;
};

/**
 * Applies a user field change, including `selectedOption.set_fields` and all derived rules.
 */
export const applyFieldChange = (
  entries,
  prevValues,
  fieldName,
  newValue,
  selectedOption = null,
) => {
  const prevVisibility = {};
  entries.forEach(entry => {
    if (entry.type === 'field') {
      prevVisibility[entry.name] = evaluateCondition(entry.show_when, prevValues);
    }
  });

  const nextValues = {
    ...prevValues,
    [fieldName]: newValue,
  };

  // Apply set_fields immediately (e.g., sanitation_type_code <-> sanitation_type_description)
  if (selectedOption && selectedOption.set_fields && typeof selectedOption.set_fields === 'object') {
    Object.entries(selectedOption.set_fields).forEach(([k, v]) => {
      nextValues[k] = v;
    });
  }

  return runDerivedUpdates(entries, nextValues, fieldName, prevVisibility);
};

/**
 * Extracts simple numeric/date constraints from Laravel-style validation strings.
 */
const parseValidationRules = validation => {
  if (!validation || typeof validation !== 'string') {
    return {};
  }
  const rules = {};
  validation.split('|').forEach(part => {
    const [key, param] = part.split(':');
    rules[key.trim()] = param !== undefined ? param.trim() : true;
  });
  return rules;
};

/**
 * Validates all visible fields (optionally filtered by step).
 */
export const validateForm = (entries, values, { step = null } = {}) => {
  const errors = {};
  const todayStr = dayjs().format('YYYY-MM-DD');

  entries.forEach(entry => {
    if (entry.type !== 'field') {
      return;
    }
    if (entry.input_type === 'hidden') {
      return;
    }
    if (step !== null && entry.step !== undefined && Number(entry.step) !== Number(step)) {
      return;
    }

    const visible = evaluateCondition(entry.show_when, values);
    if (!visible) {
      return;
    }

    const val = values[entry.name];
    const isRequired =
      Boolean(entry.required) ||
      (entry.required_when ? evaluateCondition(entry.required_when, values) : false);

    if (isRequired && isEmptyValue(val)) {
      errors[entry.name] = `${entry.label || entry.name} is required`;
      return;
    }

    if (isEmptyValue(val)) {
      return;
    }

    const vRules = parseValidationRules(entry.validation);

    if (entry.pattern && !entry.pattern.test(String(val).trim())) {
      errors[entry.name] = entry.pattern_message;
      return;
    }

    if (entry.input_type === 'text' || entry.input_type === 'textarea') {
      const str = String(val);
      const maxLen = entry.max_length || (vRules.max ? Number(vRules.max) : null);
      if (maxLen && str.length > maxLen) {
        errors[entry.name] = `${entry.label} must be at most ${maxLen} characters`;
      }
    }

    if (entry.input_type === 'number') {
      const num = Number(val);
      if (Number.isNaN(num)) {
        errors[entry.name] = `${entry.label} must be a valid number`;
        return;
      }
      const minVal =
        entry.min !== undefined
          ? Number(entry.min)
          : vRules.min !== undefined
          ? Number(vRules.min)
          : null;
      const maxVal =
        entry.max !== undefined
          ? Number(entry.max)
          : vRules.max !== undefined
          ? Number(vRules.max)
          : null;

      if (minVal !== null && num < minVal) {
        errors[entry.name] = `${entry.label} must be at least ${minVal}`;
        return;
      }
      if (vRules.gt !== undefined && num <= Number(vRules.gt)) {
        errors[entry.name] = `${entry.label} must be greater than ${vRules.gt}`;
        return;
      }
      if (maxVal !== null && num > maxVal) {
        errors[entry.name] = `${entry.label} must be at most ${maxVal}`;
        return;
      }
      if (vRules.integer && !Number.isInteger(num)) {
        errors[entry.name] = `${entry.label} must be a whole number`;
        return;
      }
      if (entry.name === 'lat' && (num < -90 || num > 90)) {
        errors[entry.name] = 'Latitude must be between -90 and 90';
        return;
      }
      if (entry.name === 'lng' && (num < -180 || num > 180)) {
        errors[entry.name] = 'Longitude must be between -180 and 180';
        return;
      }
      if (entry.name === 'differently_abled_population') {
        const total = Number(values.total_population ?? 0);
        if (num > total) {
          errors[entry.name] = `Cannot exceed Total Population (${total})`;
          return;
        }
      }
    }

    if (entry.input_type === 'time' && vRules.after) {
      // HH:mm strings sort in time order
      const earlier = values[vRules.after];
      if (!isEmptyValue(earlier) && String(val) <= String(earlier)) {
        const other = entries.find(e => e.name === vRules.after);
        errors[entry.name] = `${entry.label} must be after ${
          other?.label || vRules.after
        }`;
      }
    }

    if (entry.input_type === 'date') {
      const str = String(val);
      if (
        (entry.max === 'today' ||
          vRules.before_or_equal === 'today' ||
          entry.name === 'construction_year_containment' ||
          entry.name === 'last_emptied_date') &&
        str > todayStr
      ) {
        errors[entry.name] = `${entry.label} cannot be in the future`;
      }
    }
  });

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

/**
 * Builds a clean payload containing only visible (or hidden-input) fields.
 */
export const buildVisiblePayload = (entries, values) => {
  const payload = {};
  entries.forEach(entry => {
    if (entry.type !== 'field') {
      return;
    }
    if (entry.input_type === 'hidden') {
      if (values[entry.name] !== undefined && values[entry.name] !== null) {
        payload[entry.name] = values[entry.name];
      }
      return;
    }
    const visible = evaluateCondition(entry.show_when, values);
    if (!visible) {
      return;
    }
    const val = values[entry.name];
    if (val !== undefined) {
      payload[entry.name] = val;
    }
  });
  return payload;
};
