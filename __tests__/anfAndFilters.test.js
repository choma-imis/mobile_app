import { filterApplications } from '../src/helpers/applicationFilters';
import { endTimeFor, getDefaultTimes } from '../src/helpers/emptyingTimes';
import {
  applyAnfBuildingRules,
  applyAnfContainmentRules,
  squareAround,
} from '../src/components/dynamic_form/anfRules';
import {
  initializeFormValues,
  normalizeFormEntries,
  validateForm,
} from '../src/components/dynamic_form/formRules';

describe('application filters', () => {
  const list = [
    { id: 2962, bin: null, applicant_name: 'Mohan Malla', is_anf: true },
    { id: 7, bin: '2962', applicant_name: 'Asha', is_anf: false },
    { id: 8, bin: '55', applicant_name: 'Moses', is_anf: false },
  ];
  const all = ['bin', 'applicant_name', 'id'];
  const ids = options => filterApplications(list, options).map(a => a.id);

  test('no search shows everything', () => {
    expect(ids({ query: '', fields: all })).toEqual([2962, 7, 8]);
  });
  test('searches only the chosen fields, ignoring case and #', () => {
    expect(ids({ query: '2962', fields: all })).toEqual([2962, 7]);
    expect(ids({ query: '#2962', fields: ['id'] })).toEqual([2962]);
    expect(ids({ query: 'MO', fields: ['applicant_name'] })).toEqual([2962, 8]);
  });
  test('ANF only combines with search', () => {
    expect(ids({ query: '', fields: all, anfOnly: true })).toEqual([2962]);
    expect(ids({ query: 'moses', fields: all, anfOnly: true })).toEqual([]);
  });
});

describe('emptying times', () => {
  test('start is now and end is 30 minutes later', () => {
    expect(getDefaultTimes(new Date(2026, 11, 22, 13, 45))).toEqual({
      start_time: '13:45',
      end_time: '14:15',
    });
  });
  test('end stays on the same day, because the server needs it after start', () => {
    expect(endTimeFor('23:45')).toBe('23:59');
  });
});

describe('ANF building form', () => {
  test('makes a closed area around the tapped point', () => {
    const square = squareAround({ latitude: -16.827, longitude: 26.974 });
    expect(square).toHaveLength(4);
    const lats = square.map(p => p.latitude);
    expect(Math.max(...lats) - Math.min(...lats)).toBeCloseTo(10 / 111320, 6);
    expect((Math.max(...lats) + Math.min(...lats)) / 2).toBeCloseTo(-16.827, 6);
  });

  test('only offers toilet connections that create a containment', () => {
    const entries = applyAnfBuildingRules(
      normalizeFormEntries({
        form_fields: [
          { name: 'toilet_status', label: 'T', input_type: 'select', value: 1 },
          {
            name: 'sanitation_system_id',
            label: 'S',
            input_type: 'select',
            options: [{ value: 1 }, { value: 3 }, { value: 4 }, { value: 11 }],
          },
        ],
      }),
    );
    expect(entries[0].disabled).toBe(true);
    expect(entries[1].options.map(o => o.value)).toEqual([3, 4]);
  });
});

test('the containment form carries the application and needs a date', () => {
  const entries = applyAnfContainmentRules(
    normalizeFormEntries({
      form_fields: [
        { fields: [{ name: 'id', input_type: 'hidden', required: true, value: null }] },
        {
          group: 'Containment Information',
          fields: [
            { name: 'construction_date', label: 'Construction Date', input_type: 'date', required: false, value: null },
          ],
        },
      ],
    }),
    4,
  );
  const values = initializeFormValues(entries);
  expect(values.id).toBe(4);
  expect(validateForm(entries, values).errors.construction_date).toBeDefined();
});
