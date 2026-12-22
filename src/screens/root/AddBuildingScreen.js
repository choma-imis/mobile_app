import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Card,
  Text,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import builder from 'xmlbuilder';
import RNFB from 'react-native-blob-util';

import { Header } from '../../components/headers';
import DynamicFieldRenderer from '../../components/dynamic_form/DynamicFieldRenderer';
import {
  applyFieldChange,
  buildVisiblePayload,
  initializeFormValues,
  isEmptyValue,
  normalizeFormEntries,
  validateForm,
} from '../../components/dynamic_form/formRules';
import { applyAnfBuildingRules } from '../../components/dynamic_form/anfRules';
import {
  applyBuildingRequiredRules,
  withHouseholdServed,
} from '../../components/dynamic_form/buildingRequiredRules';
import { resolveAnfApplication } from '../../service/supervisor_service';
import { ROUTES } from '../../core/constants/routes';
import {
  getBuildingFormFields,
  getContainmentsByBin,
  storeBuilding,
} from '../../service/building_service';
import { resetBuildingCoords } from '../../store/slices/map.slice';
import { COLORS, SPACINGS } from '../../core/theme';

const generateKmlFromCoords = async coords => {
  if (!Array.isArray(coords) || coords.length < 3) {
    return null;
  }
  const first = coords[0];
  const coordStrings = coords.map(c => `${c.longitude},${c.latitude}`);
  coordStrings.push(`${first.longitude},${first.latitude}`);

  const xml = builder
    .create('kml', { encoding: 'utf-8', standalone: 'yes' })
    .att('xmlns', 'http://www.opengis.net/kml/2.2')
    .ele('Document')
    .ele('Placemark')
    .ele('name', `building_${Date.now()}`)
    .up()
    .ele('Polygon')
    .ele('outerBoundaryIs')
    .ele('LinearRing')
    .ele('tessellate', '1')
    .up()
    .ele('coordinates', coordStrings.join(' '))
    .up()
    .end({ pretty: true });

  const fileName = `building_footprint_${Date.now()}.kml`;
  const path = `${RNFB.fs.dirs.CacheDir}/${fileName}`;
  await RNFB.fs.writeFile(path, xml, 'utf8');

  const avgLat =
    coords.reduce((sum, c) => sum + Number(c.latitude), 0) / coords.length;
  const avgLng =
    coords.reduce((sum, c) => sum + Number(c.longitude), 0) / coords.length;

  return {
    file: {
      uri: `file://${path}`,
      type: 'application/vnd.google-earth.kml+xml',
      name: fileName,
    },
    lat: Number(avgLat.toFixed(6)),
    lng: Number(avgLng.toFixed(6)),
  };
};

const AddBuildingScreen = ({ navigation, route }) => {
  const dispatch = useDispatch();
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const buildingCoords = route?.params?.buildingCoords || null;
  // Set when the building is added to resolve an ANF application
  const anfApplication = route?.params?.anfApplication || null;

  const [entries, setEntries] = useState([]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadFormFields = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await getBuildingFormFields();
      const normalized = normalizeFormEntries(response.data);

      // Ensure geom file field is available if server omitted it but Building Create expects it
      const hasGeomField = normalized.some(
        e => e.type === 'field' && e.name === 'geom',
      );
      if (!hasGeomField) {
        normalized.push({
          type: 'field',
          key: 'field_geom',
          name: 'geom',
          label: 'Building Footprint (KML)',
          input_type: 'file',
          required: false,
          disabled: false,
          value: null,
        });
      }

      const requiredEntries = applyBuildingRequiredRules(normalized);
      const formEntries = anfApplication
        ? applyAnfBuildingRules(requiredEntries)
        : requiredEntries;
      let initial = initializeFormValues(formEntries);

      if (buildingCoords && buildingCoords.length >= 3) {
        try {
          const kmlInfo = await generateKmlFromCoords(buildingCoords);
          if (kmlInfo) {
            initial = {
              ...initial,
              lat: isEmptyValue(initial.lat) ? kmlInfo.lat : initial.lat,
              lng: isEmptyValue(initial.lng) ? kmlInfo.lng : initial.lng,
              geom: kmlInfo.file,
            };
          }
        } catch (kmlErr) {
          console.log('Failed to generate KML from map coords:', kmlErr);
        }
      }

      setEntries(formEntries);
      setValues(initial);
      setErrors({});
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setLoadError(
          'You do not have permission to access the Building form.',
        );
      } else {
        setLoadError(
          err?.response?.data?.message ||
            'Failed to load building form fields. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [buildingCoords, anfApplication]);

  useEffect(() => {
    loadFormFields();
  }, [loadFormFields]);

  const handleFieldChange = useCallback(
    (fieldName, newValue, selectedOption = null) => {
      setValues(prev =>
        applyFieldChange(entries, prev, fieldName, newValue, selectedOption),
      );
      setErrors(prev => {
        if (!prev[fieldName]) {
          return prev;
        }
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    },
    [entries],
  );

  // The building is already saved here, so a failure only retries the link:
  // submitting the form again would create a second building.
  const linkAnfApplication = async bin => {
    try {
      const [containment] = await getContainmentsByBin(bin);
      if (!containment) {
        throw new Error('The new building has no containment.');
      }
      await resolveAnfApplication(anfApplication.id, {
        bin,
        containment_id: containment.id,
      });
      Alert.alert(
        getLabel('ANF Resolved'),
        `Building ${bin} was created and linked to Application #${anfApplication.id}.`,
        [
          {
            text: getLabel('OK'),
            onPress: () =>
              navigation.navigate({
                name: ROUTES.application_list,
                merge: true,
              }),
          },
        ],
        { cancelable: false },
      );
    } catch (err) {
      Alert.alert(
        getLabel('Building saved, but not linked'),
        `Building ${bin} was created, but Application #${
          anfApplication.id
        } could not be linked to it.\n${
          err?.response?.data?.message || err.message
        }`,
        [
          { text: getLabel('Back to Map'), onPress: () => navigation.goBack() },
          {
            text: getLabel('Retry'),
            onPress: () => linkAnfApplication(bin),
          },
        ],
        { cancelable: false },
      );
    }
  };

  const handleSubmit = async () => {
    const { isValid, errors: validationErrors } = validateForm(entries, values);
    if (!isValid) {
      setErrors(validationErrors);
      const firstErr = Object.values(validationErrors)[0];
      Alert.alert('Validation Error', firstErr || 'Please check required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const visiblePayload = withHouseholdServed(
        entries,
        buildVisiblePayload(entries, values),
      );
      const formData = new FormData();

      Object.entries(visiblePayload).forEach(([key, val]) => {
        if (val === null || val === undefined || val === '') {
          return;
        }
        if (typeof val === 'object' && val.uri) {
          formData.append(key, {
            uri: val.uri,
            type: val.type || 'application/octet-stream',
            name: val.name || `${key}.file`,
          });
        } else if (Array.isArray(val)) {
          val.forEach(item => formData.append(`${key}[]`, String(item)));
        } else {
          formData.append(key, String(val).trim());
        }
      });

      const response = await storeBuilding(formData);
      const resData = response?.data || {};
      const generatedBin = resData.bin_generated || resData.data?.bin;

      if (anfApplication) {
        await linkAnfApplication(String(generatedBin));
        return;
      }

      if (buildingCoords) {
        dispatch(resetBuildingCoords());
      }

      Alert.alert(
        getLabel('Building Created'),
        generatedBin
          ? `Building saved successfully.\nBIN: ${generatedBin}`
          : resData.message || 'Building saved successfully.',
        [
          {
            text: getLabel('OK'),
            onPress: () => navigation.goBack(),
          },
        ],
      );
    } catch (err) {
      const status = err?.response?.status;
      const resData = err?.response?.data;

      if (status === 422 && resData?.errors) {
        const mapped = {};
        Object.entries(resData.errors).forEach(([field, msgs]) => {
          mapped[field] = Array.isArray(msgs) ? msgs[0] : String(msgs);
        });
        setErrors(mapped);
        Alert.alert(
          'Validation Failed',
          resData.message || 'Please fix the highlighted fields.',
        );
      } else if (status === 403) {
        Alert.alert(
          'Permission Denied',
          resData?.message ||
            'Your account does not have permission to create buildings.',
        );
      } else {
        Alert.alert(
          'Submission Error',
          resData?.message ||
            'Could not save building. Please check your connection and try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title={getLabel(
          anfApplication ? 'Add Building & Containment' : 'Add Building',
        )}
      />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading building form...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{loadError}</Text>
          <Button mode="contained" onPress={loadFormFields} style={styles.retryBtn}>
            Retry
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {buildingCoords && buildingCoords.length >= 3 ? (
            <Card style={styles.bannerCard}>
              <Card.Content>
                <Text style={styles.bannerTitle}>
                  {anfApplication
                    ? `For ANF Application #${anfApplication.id}`
                    : 'Footprint Attached'}
                </Text>
                <Text style={styles.bannerSubtitle}>
                  {anfApplication
                    ? 'An approximate 10 m footprint is attached at the point you tapped. Replace it below if you have the KML.'
                    : `${buildingCoords.length} polygon vertices captured from map.`}
                </Text>
              </Card.Content>
            </Card>
          ) : null}

          {entries.map(entry => (
            <DynamicFieldRenderer
              key={entry.key}
              entry={entry}
              values={values}
              error={errors[entry.name]}
              onFieldChange={handleFieldChange}
            />
          ))}

          <View style={styles.actions}>
            <Button
              mode="contained"
              loading={submitting}
              disabled={submitting}
              onPress={handleSubmit}
              contentStyle={styles.submitBtnContent}
            >
              {getLabel('Create Building')}
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

export default AddBuildingScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACINGS.lg,
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.darkGrey,
  },
  errorText: {
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: 12,
  },
  retryBtn: {
    marginTop: 8,
  },
  scrollContent: {
    padding: SPACINGS.md,
    paddingBottom: 40,
  },
  bannerCard: {
    marginBottom: 12,
    backgroundColor: '#EEF4FA',
  },
  bannerTitle: {
    fontWeight: '700',
    color: COLORS.primary,
    fontSize: 14,
  },
  bannerSubtitle: {
    color: COLORS.darkGrey,
    fontSize: 13,
    marginTop: 2,
  },
  actions: {
    marginTop: 20,
    marginBottom: 24,
  },
  submitBtnContent: {
    paddingVertical: 6,
  },
});
