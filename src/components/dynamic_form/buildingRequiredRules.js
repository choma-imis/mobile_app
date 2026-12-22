/**
 * POST storeBuilding validates with BuildingRequest::store(), which is stricter
 * than the `required` flags returned by buildings/form-fields. These rules fill
 * the gap so mandatory fields show an asterisk and are checked before upload.
 * Fields hidden by `show_when` are never treated as required.
 */

// Use categories "Public Toilet" and "Community Toilet"
const TOILET_USE_CATEGORY_IDS = [34, 35];

const unlessToiletUse = {
  field: 'use_category_id',
  operator: 'not_in',
  value: TOILET_USE_CATEGORY_IDS,
};

const REQUIRED_RULES = {
  owner_contact: {
    input_type: 'tel',
    pattern: /^\+?\d{1,15}$/,
    pattern_message:
      'Owner Contact Number must be up to 15 digits, optionally starting with +',
  },
  main_building: { required: true },
  geom: { required: true },
  tax_code: { required: true },
  functional_use_id: { required: true },
  use_category_id: { required: true },
  household_served: { required: false, required_when: unlessToiletUse },
  population_served: { required: false, required_when: unlessToiletUse },
  low_income_hh: { required: true },
  water_source_id: { required: true },
  watersupply_pipe_code: {
    required_when: { field: 'water_source_id', operator: '=', value: 1 },
  },
  toilet_count: { required: true },
  // Only visible for a sewer or drain connection, where the server needs them
  sewer_code: { required: true },
  drain_code: { required: true },
};

export const applyBuildingRequiredRules = entries =>
  entries.map(entry =>
    entry.type === 'field' && REQUIRED_RULES[entry.name]
      ? { ...entry, ...REQUIRED_RULES[entry.name] }
      : entry,
  );
