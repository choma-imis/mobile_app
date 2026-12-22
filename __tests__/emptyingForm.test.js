import {
  applyFieldChange,
  buildVisiblePayload,
  initializeFormValues,
  normalizeFormEntries,
  validateForm,
} from '../src/components/dynamic_form/formRules';
import { applyEmptyingRules } from '../src/components/dynamic_form/emptyingFormRules';

const lastTrip = { field: 'trip_no', operator: '=', value_field: 'trip_count' };
const build = ({ tripNo = 1, overrides = {} } = {}) => {
  const f = (name, input_type, extra = {}) => ({
    name, label: name, input_type, value: null, ...extra, ...overrides[name],
  });
  return applyEmptyingRules(
    normalizeFormEntries({
      application_id: 9,
      form_fields: [
        f('application_id', 'hidden', { value: 9 }),
        f('emptying_reason', 'select', {
          required: true,
          options: [{ value: 'Routine Cleaning', label: 'Routine Cleaning' }],
        }),
        f('trip_count', 'number', { required: true, validation: 'required|integer|min:1' }),
        f('trip_no', 'text', { value: tripNo, disabled: true, required: true }),
        f('volume_of_sludge', 'number', { required: true, validation: 'required|numeric|gt:0' }),
        f('emptier2', 'select', { options: [] }),
        f('start_time', 'time', { validation: 'date_format:H:i' }),
        f('end_time', 'time', { validation: 'date_format:H:i|after:start_time' }),
        f('receipt_number', 'text', { required: true, show_when: lastTrip }),
        f('receipt_image', 'file_upload', { required: true, show_when: lastTrip }),
      ],
    }),
  );
};
const fill = (entries, changes) =>
  Object.entries(changes).reduce(
    (values, [k, v]) => applyFieldChange(entries, values, k, v),
    initializeFormValues(entries),
  );
const common = {
  emptying_reason: 'Routine Cleaning',
  volume_of_sludge: '2',
  start_time: '10:00',
  end_time: '10:30',
};

test('an earlier trip needs no receipt and sends the trip numbers', () => {
  const entries = build();
  const values = fill(entries, { ...common, trip_count: '2' });
  expect(validateForm(entries, values).errors).toEqual({});
  const payload = buildVisiblePayload(entries, values);
  expect(payload).toMatchObject({ application_id: 9, trip_no: 1, trip_count: '2' });
  expect(payload).not.toHaveProperty('receipt_number');
});

test('the last trip needs receipt details', () => {
  const entries = build();
  const { errors } = validateForm(entries, fill(entries, { ...common, trip_count: '1' }));
  expect(Object.keys(errors)).toEqual(['receipt_number', 'receipt_image']);
});

test('retyping the trip count keeps the receipt already entered', () => {
  const entries = build();
  let values = fill(entries, { ...common, trip_count: '1', receipt_number: 'R1' });
  values = applyFieldChange(entries, values, 'trip_count', null);
  values = applyFieldChange(entries, values, 'trip_count', '1');
  expect(values.receipt_number).toBe('R1');
});

test('trip count cannot be below the current trip', () => {
  const entries = build({ tripNo: 3 });
  const { errors } = validateForm(entries, fill(entries, { ...common, trip_count: '2' }));
  expect(errors.trip_count).toBeDefined();
});

test('a locked, empty Emptier 2 does not block a later trip', () => {
  const entries = build({
    tripNo: 2,
    overrides: { emptier2: { required: true, disabled: true } },
  });
  const values = fill(entries, { ...common, trip_count: '3' });
  expect(validateForm(entries, values).errors).toEqual({});
});

test('times are required and must be in order', () => {
  const entries = build();
  const base = { ...common, trip_count: '2' };
  expect(
    Object.keys(validateForm(entries, fill(entries, { ...base, start_time: null, end_time: null })).errors),
  ).toEqual(['start_time', 'end_time']);
  expect(
    validateForm(entries, fill(entries, { ...base, end_time: '10:00' })).errors.end_time,
  ).toBeDefined();
});

test('sludge volume must be above zero', () => {
  const entries = build();
  const values = fill(entries, { ...common, trip_count: '2', volume_of_sludge: '0' });
  expect(validateForm(entries, values).errors.volume_of_sludge).toBeDefined();
});
