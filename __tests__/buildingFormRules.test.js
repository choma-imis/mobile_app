import {
  initializeFormValues,
  applyFieldChange,
  evaluateCondition,
  normalizeFormEntries,
  validateForm,
} from '../src/components/dynamic_form/formRules';
import {
  applyBuildingRequiredRules,
  withHouseholdServed,
} from '../src/components/dynamic_form/buildingRequiredRules';

const field = (name, extra = {}) => ({
  name,
  label: name,
  input_type: 'select',
  required: false,
  value: null,
  ...extra,
});

const isRequired = (entries, name, values) => {
  const entry = entries.find(e => e.name === name);
  return (
    Boolean(entry.required) ||
    (entry.required_when
      ? evaluateCondition(entry.required_when, values)
      : false)
  );
};

describe('group-level show_when', () => {
  const entries = normalizeFormEntries({
    data: {
      form_fields: [
        {
          group: 'Sanitation',
          group_key: 'sanitation',
          fields: [field('sanitation_system_id')],
        },
        {
          group: 'Containment Information',
          group_key: 'containment_information',
          show_when: {
            field: 'sanitation_system_id',
            operator: 'in',
            value: [3, 4],
          },
          fields: [
            field('type_id', { required: true }),
            field('pit_shape', {
              show_when: {
                field: 'sanitation_system_id',
                operator: 'in',
                value: [4],
              },
            }),
          ],
        },
      ],
    },
  });

  test('fields of a hidden group are not validated', () => {
    const values = { sanitation_system_id: 1, type_id: null };
    expect(validateForm(entries, values).isValid).toBe(true);
  });

  test('fields of a visible group are validated', () => {
    const values = { sanitation_system_id: 3, type_id: null };
    expect(validateForm(entries, values).errors.type_id).toBeDefined();
  });

  test("a field's own condition still applies inside a visible group", () => {
    const pitShape = entries.find(e => e.name === 'pit_shape');
    expect(
      evaluateCondition(pitShape.show_when, { sanitation_system_id: 3 }),
    ).toBe(false);
    expect(
      evaluateCondition(pitShape.show_when, { sanitation_system_id: 4 }),
    ).toBe(true);
  });

  test('values are cleared when the group becomes hidden', () => {
    let values = initializeFormValues(entries);
    values = applyFieldChange(entries, values, 'sanitation_system_id', 3);
    values = applyFieldChange(entries, values, 'type_id', 7);
    values = applyFieldChange(entries, values, 'sanitation_system_id', 1);
    expect(values.type_id).toBeNull();
  });
});

describe('building fields the server requires', () => {
  const entries = applyBuildingRequiredRules(
    normalizeFormEntries({
      form_fields: [
        'main_building',
        'tax_code',
        'functional_use_id',
        'use_category_id',
        'low_income_hh',
        'water_source_id',
        'toilet_count',
        'geom',
        'household_served',
        'population_served',
        'watersupply_pipe_code',
        'house_locality',
      ].map(name => field(name)),
    }),
  );

  test.each([
    'main_building',
    'tax_code',
    'functional_use_id',
    'use_category_id',
    'low_income_hh',
    'water_source_id',
    'toilet_count',
    'geom',
  ])('%s is required', name => {
    expect(isRequired(entries, name, {})).toBe(true);
  });

  test('optional fields stay optional', () => {
    expect(isRequired(entries, 'house_locality', {})).toBe(false);
  });

  test('population is optional only for public and community toilets', () => {
    ['household_served', 'population_served'].forEach(name => {
      expect(isRequired(entries, name, { use_category_id: null })).toBe(true);
      expect(isRequired(entries, name, { use_category_id: 1 })).toBe(true);
      expect(isRequired(entries, name, { use_category_id: 34 })).toBe(false);
      expect(isRequired(entries, name, { use_category_id: '35' })).toBe(false);
    });
  });

  test('water pipe code is required only for municipal water', () => {
    expect(
      isRequired(entries, 'watersupply_pipe_code', { water_source_id: 1 }),
    ).toBe(true);
    expect(
      isRequired(entries, 'watersupply_pipe_code', { water_source_id: 2 }),
    ).toBe(false);
  });
});

describe('API of 17 December', () => {
  test('sends household_served as 0 when the form no longer has the field', () => {
    const entries = normalizeFormEntries({ form_fields: [field('tax_code')] });
    expect(withHouseholdServed(entries, { tax_code: 'T' })).toEqual({
      tax_code: 'T',
      household_served: 0,
    });
  });

  test('leaves household_served alone when the form has the field', () => {
    const entries = normalizeFormEntries({
      form_fields: [field('household_served')],
    });
    expect(withHouseholdServed(entries, { household_served: 4 })).toEqual({
      household_served: 4,
    });
  });

  test('population stays optional for public toilets when the API marks it required', () => {
    const entries = applyBuildingRequiredRules(
      normalizeFormEntries({
        form_fields: [field('population_served', { required: true })],
      }),
    );
    expect(isRequired(entries, 'population_served', { use_category_id: 34 })).toBe(false);
  });

  test('not_in [null, ""] means "has a value"', () => {
    const rule = { field: 'bin', operator: 'not_in', value: [null, ''] };
    expect(evaluateCondition(rule, { bin: null })).toBe(false);
    expect(evaluateCondition(rule, { bin: '' })).toBe(false);
    expect(evaluateCondition(rule, { bin: '000123' })).toBe(true);
  });
});

test('owner contact with a leading zero is caught before upload', () => {
  const entries = applyBuildingRequiredRules(
    normalizeFormEntries({
      form_fields: [field('owner_contact', { required: true })],
    }),
  );
  const check = owner_contact =>
    validateForm(entries, { owner_contact }).errors.owner_contact;
  expect(check('0970000000')).toContain('without the leading 0');
  expect(check('970000000')).toBeUndefined();
});
