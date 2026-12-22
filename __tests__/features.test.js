/**
 * Features testers rely on. `npm run release:android` runs this before building,
 * so an APK cannot be made if one of them is missing. Add new features here.
 */
const fs = require('fs');
const path = require('path');

const read = file =>
  fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');

const { ROUTES } = require('../src/core/constants/routes');

describe('Home cards', () => {
  const home = read('screens/root/HomeScreen.js');
  test.each([
    ['Building Map', 'building_map'],
    ['Buildings Data', 'building_data'],
    ['Add Household', 'add_household'],
    ['Household Data', 'household_data'],
    ['Water & Sewer', 'water_sewer_customers'],
    ['Emptying Service', 'application_list'],
    ['Sludge Collection', 'sludge_collection_list'],
    ['Sewer Map', 'sewage_map'],
    ['Sewer Data', 'sewage_data'],
  ])('%s', (title, route) => {
    expect(home).toContain(`title={getLabel("${title}")}`);
    expect(home).toContain(`ROUTES.${route}`);
  });

  test('no separate Add Building card', () => {
    expect(home).not.toContain('ROUTES.add_building');
  });
});

describe('screens are registered', () => {
  const stack = read('navigation/RootStack.js');
  test.each([
    'building_map',
    'building_data',
    'kml_viewer',
    'add_building',
    'add_household',
    'household_data',
    'water_sewer_customers',
    'water_sewer_map',
    'water_sewer_form',
    'application_list',
    'empty_submission',
    'anf_resolve_map',
    'add_containment',
    'sludge_collection_list',
    'sludge_disposal_form',
    'sewage_map',
    'sewage_data',
  ])('%s', route => {
    expect(ROUTES[route]).toBeDefined();
    expect(stack).toContain(`name={ROUTES.${route}}`);
  });
});

describe('features inside screens', () => {
  test.each([
    ['emptying list filter bar', 'screens/root/ApplicationListScreen.js', '<SearchFilterBar'],
    ['ANF section on applications', 'components/common/ApplicationListCard.js', 'Address Not Found (ANF)'],
    ['automatic emptying times', 'screens/root/EmptyingSubmissionScreen.js', 'getDefaultTimes()'],
    ['ANF: add building', 'screens/root/AnfResolveMapScreen.js', 'Add Building & Containment'],
    ['ANF: select building', 'screens/root/AnfResolveMapScreen.js', 'Select This Building'],
    ['ANF: add containment', 'screens/root/AnfResolveMapScreen.js', 'Add Containment'],
    ['default-location button', 'components/mapcomponent/MapComponent.js', 'Zoom to Choma Default Location'],
    ['remove marker on Water & Sewer map', 'screens/root/WaterSewerMapScreen.js', 'onRemoveMarker={handleClearMarker}'],
    ['shared containment cards', 'screens/root/AddHouseholdScreen.js', 'containment_cards'],
    ['save household offline', 'screens/root/AddHouseholdScreen.js', 'Save Offline'],
    ['partner logos on login', 'screens/auth/SigninScreen.js', 'IMAGES.partner_logos'],
  ])('%s', (_name, file, text) => {
    expect(read(file)).toContain(text);
  });
});
