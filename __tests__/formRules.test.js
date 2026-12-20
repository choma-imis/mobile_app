import {
  applyFieldChange,
  buildVisiblePayload,
  evaluateCondition,
  getVisibleOptions,
  initializeFormValues,
  normalizeFormEntries,
  validateForm,
} from '../src/components/dynamic_form/formRules';

describe('Dynamic Form Rules Engine', () => {
  test('normalizes grouped Building form_fields response', () => {
    const raw = {
      success: true,
      data: {
        form_fields: [
          {
            group: 'Owner Information',
            group_key: 'owner_information',
            fields: [
              {
                name: 'owner_name',
                label: 'Owner Name',
                input_type: 'text',
                required: true,
                value: null,
              },
            ],
          },
        ],
      },
    };
    const entries = normalizeFormEntries(raw);
    expect(entries).toHaveLength(2);
    expect(entries[0].type).toBe('section');
    expect(entries[0].section_title).toBe('Owner Information');
    expect(entries[1].type).toBe('field');
    expect(entries[1].name).toBe('owner_name');
  });

  test('treats 0 as a real value distinct from null/empty in show_when', () => {
    expect(
      evaluateCondition(
        { field: 'presence_of_toilet', operator: '=', value: 0 },
        { presence_of_toilet: null },
      ),
    ).toBe(false);
    expect(
      evaluateCondition(
        { field: 'presence_of_toilet', operator: '=', value: 0 },
        { presence_of_toilet: 0 },
      ),
    ).toBe(true);
    expect(
      evaluateCondition(
        { field: 'presence_of_toilet', operator: '=', value: 1 },
        { presence_of_toilet: '1' },
      ),
    ).toBe(true);
  });

  test('handles Household population sum_of, differently_abled validation, and last_emptied_date clear_when_hidden', () => {
    const entries = normalizeFormEntries({
      form_fields: [
        { section_title: 'Building' },
        {
          name: 'bin',
          label: 'BIN',
          input_type: 'option',
          required: true,
          value: null,
          options: [{ value: '000123', label: '000123' }],
        },
        {
          name: 'male_population',
          label: 'Male Population',
          input_type: 'number',
          required: true,
          min: 0,
          value: 0,
        },
        {
          name: 'female_population',
          label: 'Female Population',
          input_type: 'number',
          required: true,
          min: 0,
          value: 0,
        },
        {
          name: 'total_population',
          label: 'Total Population',
          input_type: 'number',
          disabled: true,
          value: 0,
          sum_of: ['male_population', 'female_population'],
        },
        {
          name: 'differently_abled_population',
          label: 'Differently Abled Population',
          input_type: 'number',
          required: true,
          min: 0,
          value: 0,
        },
        {
          name: 'containment_emptied_status',
          label: 'Emptying Status',
          input_type: 'option',
          display: 'segmented',
          value: null,
        },
        {
          name: 'last_emptied_date',
          label: 'Last Emptied Date',
          input_type: 'date',
          value: null,
          show_when: {
            field: 'containment_emptied_status',
            operator: '=',
            value: 1,
          },
          clear_when_hidden: true,
        },
      ],
    });

    let values = initializeFormValues(entries);
    values = applyFieldChange(entries, values, 'bin', '000123');
    expect(values.bin).toBe('000123');

    values = applyFieldChange(entries, values, 'male_population', '3');
    values = applyFieldChange(entries, values, 'female_population', '4');
    expect(values.total_population).toBe(7);

    values = applyFieldChange(entries, values, 'differently_abled_population', '8');
    let check = validateForm(entries, values);
    expect(check.isValid).toBe(false);
    expect(check.errors.differently_abled_population).toBeDefined();

    values = applyFieldChange(entries, values, 'differently_abled_population', '2');
    check = validateForm(entries, values);
    expect(check.isValid).toBe(true);

    // Emptying status Yes -> set date -> change to No -> date must clear
    values = applyFieldChange(entries, values, 'containment_emptied_status', 1);
    values = applyFieldChange(entries, values, 'last_emptied_date', '2025-05-01');
    expect(values.last_emptied_date).toBe('2025-05-01');

    values = applyFieldChange(entries, values, 'containment_emptied_status', 0);
    expect(values.last_emptied_date).toBeNull();
  });

  test('auto-calculates volume_containment for rectangular and cylindrical dimensions while remaining editable', () => {
    const entries = normalizeFormEntries({
      form_fields: [
        { name: 'tank_length', label: 'Length', input_type: 'number', value: null },
        { name: 'tank_width', label: 'Width', input_type: 'number', value: null },
        { name: 'tank_depth', label: 'Depth', input_type: 'number', value: null },
        { name: 'pit_diameter', label: 'Diameter', input_type: 'number', value: null },
        { name: 'pit_depth', label: 'Pit Depth', input_type: 'number', value: null },
        {
          name: 'volume_containment',
          label: 'Volume',
          input_type: 'number',
          value: null,
          calculate_from: ['tank_length', 'tank_width', 'tank_depth', 'pit_diameter', 'pit_depth'],
        },
      ],
    });

    let values = initializeFormValues(entries);
    values = applyFieldChange(entries, values, 'tank_length', '2');
    values = applyFieldChange(entries, values, 'tank_width', '1.5');
    values = applyFieldChange(entries, values, 'tank_depth', '3');
    expect(values.volume_containment).toBe(9);

    // Direct manual override stays editable
    values = applyFieldChange(entries, values, 'volume_containment', '10.5');
    expect(values.volume_containment).toBe('10.5');

    // Cylindrical pit: pi * (1.5/2)^2 * 2.5 = 4.42
    values = applyFieldChange(entries, values, 'pit_diameter', '1.5');
    values = applyFieldChange(entries, values, 'pit_depth', '2.5');
    expect(values.volume_containment).toBe(4.42);
  });

  test('applies Water & Sewer sanitation set_fields and omits hidden fields from payload', () => {
    const entries = normalizeFormEntries({
      form_fields: [
        {
          name: 'bin',
          label: 'BIN',
          input_type: 'text',
          value: '000123',
          disabled: true,
        },
        {
          name: 'sanitation_type_code',
          label: 'Sanitation Type Code',
          input_type: 'select',
          value: '1',
          options: [
            { value: '1', label: '1', set_fields: { sanitation_type_description: 'Septic Tank' } },
            { value: '4', label: '4', set_fields: { sanitation_type_description: 'Offsite/Sewer' } },
          ],
        },
        {
          name: 'sanitation_type_description',
          label: 'Sanitation Type Description',
          input_type: 'select',
          value: 'Septic Tank',
          options: [
            { value: 'Septic Tank', label: 'Septic Tank', set_fields: { sanitation_type_code: '1' } },
            { value: 'Offsite/Sewer', label: 'Offsite/Sewer', set_fields: { sanitation_type_code: '4' } },
          ],
        },
        {
          name: 'effluent_connection_type_id',
          label: 'Effluent Outlet Connection',
          input_type: 'select',
          value: '2',
          show_when: { field: 'sanitation_type_code', operator: '=', value: '1' },
          clear_when_hidden: true,
        },
        {
          name: 'sewer_code',
          label: 'Sewer Code',
          input_type: 'select',
          value: null,
          show_when: { field: 'sanitation_type_code', operator: '=', value: '4' },
          clear_when_hidden: true,
        },
      ],
    });

    let values = initializeFormValues(entries);
    expect(values.effluent_connection_type_id).toBe('2');

    const offsiteOpt = entries
      .find(e => e.name === 'sanitation_type_description')
      .options.find(o => o.value === 'Offsite/Sewer');

    values = applyFieldChange(
      entries,
      values,
      'sanitation_type_description',
      'Offsite/Sewer',
      offsiteOpt,
    );

    expect(values.sanitation_type_code).toBe('4');
    expect(values.effluent_connection_type_id).toBeNull();

    values = applyFieldChange(entries, values, 'sewer_code', 'S-001');
    const payload = buildVisiblePayload(entries, values);
    expect(payload.bin).toBe('000123');
    expect(payload.sanitation_type_code).toBe('4');
    expect(payload.sewer_code).toBe('S-001');
    expect('effluent_connection_type_id' in payload).toBe(false);
  });

  test('filters dropdown options by option-level show_when and clears invalid selection', () => {
    const entries = normalizeFormEntries({
      form_fields: [
        { name: 'toilet_connection_id', label: 'Connection', input_type: 'select', value: 'septic' },
        {
          name: 'containment_type_id',
          label: 'Containment Type',
          input_type: 'select',
          value: 'septic_single',
          options: [
            {
              value: 'septic_single',
              label: 'Single Septic',
              show_when: { field: 'toilet_connection_id', operator: '=', value: 'septic' },
            },
            {
              value: 'pit_lined',
              label: 'Lined Pit',
              show_when: { field: 'toilet_connection_id', operator: '=', value: 'pit' },
            },
          ],
        },
      ],
    });

    let values = initializeFormValues(entries);
    expect(getVisibleOptions(entries[1], values)).toHaveLength(1);
    expect(values.containment_type_id).toBe('septic_single');

    values = applyFieldChange(entries, values, 'toilet_connection_id', 'pit');
    expect(values.containment_type_id).toBeNull();
    expect(getVisibleOptions(entries[1], values)[0].value).toBe('pit_lined');
  });
});
