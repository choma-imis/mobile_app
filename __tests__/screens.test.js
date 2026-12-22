import React from 'react';
import { Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';

// Screens pull in many modules, which is slow to transform on a cold cache
jest.setTimeout(30000);

const mockState = {
  auth: { contentsLabel: null, permissions: {} },
  map: { buildingCoords: [], mapType: 'standard' },
};
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };

jest.mock('react-redux', () => ({
  useSelector: selector => selector(mockState),
  useDispatch: () => jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useFocusEffect: effect => require('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-maps', () => {
  const R = require('react');
  const stub = name => {
    const C = R.forwardRef((props, _ref) =>
      R.createElement(name, props, props.children),
    );
    C.displayName = name;
    return C;
  };
  return {
    __esModule: true,
    default: stub('MapView'),
    Marker: stub('Marker'),
    Polygon: stub('Polygon'),
    WMSTile: stub('WMSTile'),
    PROVIDER_GOOGLE: 'google',
    MAP_TYPES: { HYBRID: 'hybrid' },
  };
});
jest.mock('react-native-paper', () => {
  const R = require('react');
  return new Proxy(
    { __esModule: true },
    {
      get: (target, name) => {
        if (name in target || typeof name !== 'string') {
          return target[name];
        }
        target[name] = props => R.createElement(name, props, props.children);
        target[name].Content = props =>
          R.createElement('Content', props, props.children);
        return target[name];
      },
    },
  );
});
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-blob-util', () => ({
  fs: { dirs: { CacheDir: '/tmp' }, writeFile: jest.fn(async () => {}) },
}));
jest.mock('../src/components/headers', () => ({ Header: 'Header' }));
jest.mock('../src/components/errorComponent', () => ({
  ErrorMessage: 'ErrorMessage',
}));
jest.mock('../src/components/common/SearchFilterBar', () => 'SearchFilterBar');
jest.mock('../src/components/common/WmsView', () => 'WmsView');
jest.mock('../src/components/common/PrimarySpinner', () => 'PrimarySpinner');
jest.mock('../src/components/common/LoadingSpinner', () => 'LoadingSpinner');
jest.mock('../src/components/common/ApplicationCard', () => 'ApplicationCard');
jest.mock('../src/components/buildings_map/SaveDataModal', () => 'SaveModal');
jest.mock('../src/components/buildings_map/MapInfoModal', () => 'InfoModal');
jest.mock('../src/components/buildings_map/MapInfoButton', () => 'InfoButton');
jest.mock('../src/components/dynamic_form/DynamicFieldRenderer', () => ({
  __esModule: true,
  default: 'DynamicFieldRenderer',
}));
jest.mock('../src/helpers/permissions', () => ({
  askStoragePermission: jest.fn(),
  askLocationPermission: jest.fn(),
}));
// A GPS fix that never arrives must not stop a map from opening
jest.mock('../src/helpers/location', () => ({
  getCurrentLocation: () => new Promise(() => {}),
}));
jest.mock('../src/hooks/PermissionContext', () => ({
  usePermissionContext: () => ({
    permissionStatus: true,
    locationEnabled: true,
    requestPermissions: jest.fn(),
  }),
}));
jest.mock('../src/axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));
jest.mock('../src/service/water_sewer_service', () => ({
  getBuildingByPoint: jest.fn(),
}));
jest.mock('../src/service/household_service', () => ({
  getHouseholdFormFields: jest.fn(),
  storeHousehold: jest.fn(),
}));

const client = require('../src/axios').default;
const { getBuildingByPoint } = require('../src/service/water_sewer_service');
const {
  getHouseholdFormFields,
} = require('../src/service/household_service');

const deferred = () => {
  const d = {};
  d.promise = new Promise((resolve, reject) => Object.assign(d, { resolve, reject }));
  return d;
};
const mount = async element => {
  let tree;
  await act(async () => {
    tree = renderer.create(element);
  });
  return tree;
};
const textOf = node =>
  typeof node === 'string' ? node : node.children.map(textOf).join(' ');
const tap = { nativeEvent: { coordinate: { latitude: -16.81, longitude: 26.98 } } };

beforeEach(() => {
  mockState.map.buildingCoords = [];
  mockNavigation.navigate.mockReset();
  client.get.mockReset().mockResolvedValue({ data: {} });
  getBuildingByPoint.mockReset();
  getHouseholdFormFields.mockReset();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('Building Map', () => {
  const Screen = require('../src/screens/root/BuildingMapScreen').default;

  test('opens without waiting for a GPS fix', async () => {
    const tree = await mount(<Screen />);
    expect(tree.root.findAllByType('MapView')).toHaveLength(1);
  });

  test('draws a footprint with several markers', async () => {
    mockState.map.buildingCoords = [
      { latitude: -16.81, longitude: 26.98 },
      { latitude: -16.82, longitude: 26.98 },
      { latitude: -16.82, longitude: 26.99 },
    ];
    const tree = await mount(<Screen />);
    expect(tree.root.findAllByType('Marker').length).toBeGreaterThan(3);
  });
});

describe('Water & Sewer map', () => {
  const Screen = require('../src/screens/root/WaterSewerMapScreen').default;
  const header = tree => tree.root.findByType('Header').props;
  const map = tree => tree.root.findByType('MapView').props;

  test('Remove Marker clears the point and ignores its pending lookup', async () => {
    const lookup = deferred();
    getBuildingByPoint.mockReturnValue(lookup.promise);
    const tree = await mount(<Screen navigation={mockNavigation} />);
    await act(async () => map(tree).onPress(tap));
    expect(header(tree).showRemoveMarker).toBe(true);

    await act(async () => header(tree).onRemoveMarker());
    await act(async () =>
      lookup.resolve({ data: { data: { found: true, building: { bin: 'B1' } } } }),
    );
    expect(tree.root.findAllByType('Marker')).toHaveLength(0);
    expect(textOf(tree.root)).not.toContain('Building Found');
  });

  test('zoom buttons stay above the card, whatever its height', async () => {
    const tree = await mount(<Screen navigation={mockNavigation} />);
    const card = tree.root.findAll(
      n => n.type === 'Card' && n.props.onLayout,
    )[0];
    await act(async () =>
      card.props.onLayout({ nativeEvent: { layout: { height: 240 } } }),
    );
    expect(map(tree).mapPadding.bottom).toBeGreaterThanOrEqual(256);
  });

  test('has a default-location button', async () => {
    const tree = await mount(<Screen navigation={mockNavigation} />);
    expect(
      tree.root.findAll(
        n => n.props.accessibilityLabel === 'Zoom to Choma Default Location',
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe('Emptying applications with ANF status', () => {
  const Screen = require('../src/screens/root/ApplicationListScreen').default;
  const open = async application => {
    client.get.mockResolvedValue({
      data: {
        success: true,
        data: { applications: [application], pagination: { last_page: 1 } },
      },
    });
    return mount(
      <Screen navigation={mockNavigation} route={{ params: { emptying: true } }} />,
    );
  };
  const start = tree =>
    tree.root.findAll(n => n.type === 'Icon' && n.props.name === 'form-select')[0]
      .props.onPress();

  test('shows the ANF section and sends the user to resolve it', async () => {
    const tree = await open({ id: 4, is_anf: true, geometry: null });
    expect(textOf(tree.root)).toContain('Address Not Found (ANF)');

    start(tree);
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
    Alert.alert.mock.calls[0][2][1].onPress();
    expect(mockNavigation.navigate.mock.calls[0][0]).toBe('anf_resolve_map');
  });

  test('other applications open the emptying form with no ANF section', async () => {
    const tree = await open({ id: 5, is_anf: false });
    expect(textOf(tree.root)).not.toContain('Address Not Found');
    start(tree);
    expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
  });
});

describe('Household shared containment', () => {
  const Screen = require('../src/screens/root/AddHouseholdScreen').default;
  const form = (bin, options) => ({
    data: {
      form_fields: [
        {
          name: 'bin',
          label: 'BIN',
          input_type: 'option',
          value: bin,
          options: [{ value: 'A' }, { value: 'B' }],
        },
        { name: 'containment_id', label: 'ID', input_type: 'select', value: null, options },
      ],
    },
  });
  const field = (tree, name) =>
    tree.root
      .findAllByType('DynamicFieldRenderer')
      .find(n => n.props.entry.name === name);

  test("changing the BIN removes the previous building's containments", async () => {
    getHouseholdFormFields
      .mockResolvedValueOnce(form(null, []))
      .mockResolvedValueOnce(form('A', [{ value: 'C1' }]));
    const tree = await mount(<Screen navigation={mockNavigation} />);
    await act(async () => field(tree, 'bin').props.onFieldChange('bin', 'A'));
    await act(async () =>
      field(tree, 'containment_id').props.onFieldChange('containment_id', 'C1'),
    );
    expect(field(tree, 'containment_id').props.values.containment_id).toBe('C1');

    const pending = deferred();
    getHouseholdFormFields.mockReturnValueOnce(pending.promise);
    await act(async () => field(tree, 'bin').props.onFieldChange('bin', 'B'));
    const { entry, values } = field(tree, 'containment_id').props;
    expect(entry.options).toEqual([]);
    expect(values.containment_id).toBeNull();

    await act(async () => pending.reject(new Error('offline')));
    expect(
      field(tree, 'containment_id').props.fieldConfig.containment_id
        .emptyOptionsMessage,
    ).toContain('Could not load');
  });
});

describe('Emptying form', () => {
  const Screen =
    require('../src/screens/root/EmptyingSubmissionScreen').default;

  test('submits the trip numbers and the selected reason', async () => {
    const f = (name, input_type, extra = {}) => ({
      name, label: name, input_type, value: null, ...extra,
    });
    client.get.mockResolvedValue({
      data: {
        form_fields: [
          f('application_id', 'hidden', { value: 7 }),
          f('emptying_reason', 'select', { required: true, options: [] }),
          f('trip_count', 'number', { required: true }),
          f('trip_no', 'text', { value: 1, disabled: true }),
        ],
      },
    });
    client.post.mockReset().mockResolvedValue({ data: { status: true } });
    const tree = await mount(
      <Screen navigation={mockNavigation} route={{ params: { item: { id: 7 } } }} />,
    );
    expect(client.get).toHaveBeenCalledWith('emptyingForm-fields/7');

    const set = (name, value) =>
      act(async () =>
        tree.root
          .findAllByType('DynamicFieldRenderer')[0]
          .props.onFieldChange(name, value),
      );
    const submit = () =>
      act(async () => tree.root.findByType('Button').props.onPress());

    await submit();
    expect(client.post).not.toHaveBeenCalled();

    await set('emptying_reason', 'Routine Cleaning');
    await set('trip_count', '2');
    await set('start_time', '10:00');
    const values = () =>
      tree.root.findAllByType('DynamicFieldRenderer')[0].props.values;
    expect(values().end_time).toBe('10:30');
    await set('end_time', '10:45');
    await set('start_time', '10:05');
    expect(values().end_time).toBe('10:45');
    await submit();
    const [url, body] = client.post.mock.calls[0];
    expect(url).toBe('save-emptying');
    expect(Object.fromEntries(body.entries())).toEqual({
      application_id: '7',
      emptying_reason: 'Routine Cleaning',
      trip_count: '2',
      trip_no: '1',
    });
  });
});

describe('Resolve ANF scenarios', () => {
  const Screen = require('../src/screens/root/AnfResolveMapScreen').default;
  const lookUp = async response => {
    getBuildingByPoint.mockImplementation(() => response());
    const tree = await mount(
      <Screen
        navigation={mockNavigation}
        route={{ params: { application: { id: 4 } } }}
      />,
    );
    await act(async () => tree.root.findByType('MapView').props.onPress(tap));
    return tree;
  };
  const found = containments => async () => ({
    data: { data: { found: true, building: { bin: '3966', ward: 1 }, containments } },
  });
  const button = (tree, label) =>
    tree.root
      .findAll(n => n.type === 'Button')
      .find(n => textOf(n).includes(label));

  test('no building: offers to add building and containment', async () => {
    const tree = await lookUp(async () => ({ data: { data: { found: false } } }));
    button(tree, 'Add Building & Containment').props.onPress();
    const [route, params] = mockNavigation.navigate.mock.calls[0];
    expect(route).toBe('add_building');
    expect(params.anfApplication.id).toBe(4);
    expect(params.buildingCoords).toHaveLength(4);
  });

  test('building without containment: offers to add a containment', async () => {
    const tree = await lookUp(found([]));
    expect(button(tree, 'Select This Building')).toBeUndefined();
    button(tree, 'Add Containment').props.onPress();
    expect(mockNavigation.navigate).toHaveBeenCalledWith('add_containment', {
      bin: '3966',
      application: { id: 4 },
    });
  });

  test('building with containment: resolves with that containment', async () => {
    const tree = await lookUp(found([{ id: '3966-1', type: 'Pit', size: 3 }]));
    client.patch.mockReset().mockResolvedValue({ data: { status: true } });
    await act(async () => button(tree, 'Select This Building').props.onPress());
    expect(client.patch).toHaveBeenCalledWith('applications/4/resolve-anf', {
      bin: '3966',
      containment_id: '3966-1',
    });
  });

  test('a failed lookup does not offer to add a building', async () => {
    const tree = await lookUp(() => Promise.reject(new Error('offline')));
    expect(button(tree, 'Add Building')).toBeUndefined();
    expect(textOf(tree.root)).toContain('Failed to look up building');
  });
});

describe('Adding a building for an ANF application', () => {
  const Screen = require('../src/screens/root/AddBuildingScreen').default;

  test('links the new building, and a failed link never saves it twice', async () => {
    client.get.mockImplementation(async url =>
      url === 'buildings/form-fields'
        ? { data: { form_fields: [{ name: 'house_locality', label: 'L', input_type: 'text' }] } }
        : { data: { containments: [{ id: '5' }] } },
    );
    client.post.mockReset().mockResolvedValue({ data: { bin_generated: '7250' } });
    client.patch
      .mockReset()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ data: { status: true } });
    const tree = await mount(
      <Screen
        navigation={mockNavigation}
        route={{
          params: {
            anfApplication: { id: 4 },
            buildingCoords: [
              { latitude: 0, longitude: 0 },
              { latitude: 0, longitude: 1 },
              { latitude: 1, longitude: 1 },
            ],
          },
        }}
      />,
    );
    await act(async () => tree.root.findByType('Button').props.onPress());
    const [title, , buttons] = Alert.alert.mock.calls[0];
    expect(title).toBe('Building saved, but not linked');
    await act(async () => buttons[1].onPress());

    expect(client.post).toHaveBeenCalledTimes(1);
    expect(client.patch).toHaveBeenLastCalledWith('applications/4/resolve-anf', {
      bin: '7250',
      containment_id: '5',
    });
  });
});
