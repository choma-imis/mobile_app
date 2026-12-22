/**
 * Corrects emptyingForm-fields where it differs from what save-emptying
 * (EmptyingRequest) actually validates.
 */
const OVERRIDES = {
  // Required when saving, but not marked required on the second and later trips
  start_time: { required: true },
  end_time: { required: true },
  // Optional when saving, but marked required and locked on later trips
  emptier2: { required: false },
};

// Shown on the last trip only; keep them while the trip count is being retyped
const LAST_TRIP_FIELDS = [
  'receipt_number',
  'total_cost',
  'house_image',
  'receipt_image',
];

export const applyEmptyingRules = entries =>
  entries.map(entry => {
    if (entry.type !== 'field') {
      return entry;
    }
    if (entry.name === 'trip_count') {
      const currentTrip = entries.find(e => e.name === 'trip_no')?.value;
      return { ...entry, min: Number(currentTrip) || 1 };
    }
    if (LAST_TRIP_FIELDS.includes(entry.name)) {
      return { ...entry, clear_when_hidden: false };
    }
    return { ...entry, ...OVERRIDES[entry.name] };
  });
