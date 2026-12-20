import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Banner,
  Button,
  Text,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import DynamicFieldRenderer from '../../components/dynamic_form/DynamicFieldRenderer';
import {
  applyFieldChange,
  buildVisiblePayload,
  initializeFormValues,
  isEmptyValue,
  normalizeFormEntries,
  runDerivedUpdates,
  validateForm,
} from '../../components/dynamic_form/formRules';
import {
  getHouseholdFormFields,
  storeHousehold,
} from '../../service/household_service';
import { addHouseholdDraft } from '../../store/slices/map.slice';
import { COLORS, SPACINGS } from '../../core/theme';

const AddHouseholdScreen = ({ navigation }) => {
  const dispatch = useDispatch();
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const [entries, setEntries] = useState([]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshingBin, setRefreshingBin] = useState(false);
  const [binRefreshFailed, setBinRefreshFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const binRequestSeqRef = useRef(0);

  const loadInitialForm = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await getHouseholdFormFields();
      const normalized = normalizeFormEntries(response.data);
      const initialValues = initializeFormValues(normalized);
      setEntries(normalized);
      setValues(initialValues);
      setErrors({});
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setLoadError(
          'You do not have permission to load the Add Household form.',
        );
      } else {
        setLoadError(
          err?.response?.data?.message ||
            'Failed to load household form fields. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialForm();
  }, [loadInitialForm]);

  const binField = useMemo(
    () => entries.find(e => e.type === 'field' && e.name === 'bin'),
    [entries],
  );
  const hasNoBuildings =
    !loading &&
    !loadError &&
    binField &&
    (!Array.isArray(binField.options) || binField.options.length === 0);

  /**
   * Refreshes GET /api/households/form-fields?bin={bin} when BIN changes
   * so Shared Containment (`containment_id`) options reflect the selected BIN.
   */
  const refreshForBin = useCallback(async selectedBin => {
    const seq = ++binRequestSeqRef.current;
    setRefreshingBin(true);
    setBinRefreshFailed(false);
    // Drop the previous building's containments while the new ones load
    setEntries(prev =>
      prev.map(entry =>
        entry.name === 'containment_id' ? { ...entry, options: [] } : entry,
      ),
    );
    try {
      const response = await getHouseholdFormFields(selectedBin);
      if (seq !== binRequestSeqRef.current) {
        return;
      }
      const updatedEntries = normalizeFormEntries(response.data);
      setEntries(updatedEntries);
      setValues(prev => {
        const merged = {
          ...prev,
          bin: String(selectedBin),
          containment_id: null,
        };
        return runDerivedUpdates(updatedEntries, merged, 'bin', {});
      });
    } catch (err) {
      if (seq !== binRequestSeqRef.current) {
        return;
      }
      console.log('Failed to refresh household form for BIN:', err);
      setBinRefreshFailed(true);
      Alert.alert(
        'Refresh Error',
        err?.response?.data?.message ||
          'Could not refresh connected containment options for the selected BIN.',
      );
    } finally {
      if (seq === binRequestSeqRef.current) {
        setRefreshingBin(false);
      }
    }
  }, []);

  const handleFieldChange = useCallback(
    (fieldName, newValue, selectedOption = null) => {
      // Keep BIN strictly as a string so leading zeros (e.g. "000123") are preserved
      const normalizedValue =
        fieldName === 'bin' && !isEmptyValue(newValue)
          ? String(newValue)
          : newValue;

      setValues(prev => {
        const updated = applyFieldChange(
          entries,
          prev,
          fieldName,
          normalizedValue,
          selectedOption,
        );
        if (fieldName === 'bin') {
          updated.containment_id = null;
        }
        return updated;
      });

      setErrors(prev => {
        if (!prev[fieldName]) {
          return prev;
        }
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });

      if (fieldName === 'bin' && !isEmptyValue(normalizedValue)) {
        refreshForBin(normalizedValue);
      }
    },
    [entries, refreshForBin],
  );

  const handleSubmitHousehold = async () => {
    const { isValid, errors: validationErrors } = validateForm(entries, values);
    if (!isValid) {
      setErrors(validationErrors);
      const firstErr = Object.values(validationErrors)[0];
      Alert.alert('Validation Error', firstErr || 'Please check required fields.');
      return;
    }

    const payload = buildVisiblePayload(entries, values);
    const formData = new FormData();

    Object.entries(payload).forEach(([key, val]) => {
      if (val === null || val === undefined || val === '') {
        return;
      }
      // Read-only auto-generated code should not be sent
      if (key === 'household_code' || key === 'total_population') {
        return;
      }
      if (typeof val === 'object' && val.uri) {
        formData.append(key, {
          uri: val.uri,
          type: val.type || 'image/jpeg',
          name: val.name || `${key}.jpg`,
        });
      } else if (Array.isArray(val)) {
        val.forEach(item => formData.append(`${key}[]`, String(item)));
      } else {
        formData.append(key, String(val).trim());
      }
    });

    setSubmitting(true);
    try {
      const response = await storeHousehold(formData);
      const resData = response?.data || {};
      const createdCode =
        resData?.data?.household_code || resData?.household_code || null;

      // Also keep a synced local copy so saved household records remain accessible offline
      dispatch(
        addHouseholdDraft({
          ...payload,
          household_code: createdCode || payload.household_code || null,
          synced: true,
        }),
      );

      Alert.alert(
        getLabel('Household Created'),
        createdCode
          ? `Household created successfully.\nHH Code: ${createdCode}`
          : resData.message || 'Household created successfully.',
        [
          {
            text: getLabel('Add Another'),
            onPress: () => loadInitialForm(),
          },
          {
            text: getLabel('Done'),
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
          resData.message || 'Please review the highlighted fields.',
        );
      } else if (status === 403) {
        Alert.alert(
          'Permission Denied',
          resData?.message ||
            'Your account does not have permission to create households.',
        );
      } else {
        Alert.alert(
          'Submission Failed',
          resData?.message ||
            'Could not submit household right now. Would you like to save it as a local draft?',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Save Local Draft',
              onPress: () => {
                dispatch(addHouseholdDraft(payload));
                Alert.alert('Saved', 'Household saved to local drafts.');
              },
            },
          ],
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveOffline = () => {
    const { isValid, errors: validationErrors } = validateForm(entries, values);
    if (!isValid) {
      setErrors(validationErrors);
      const firstErr = Object.values(validationErrors)[0];
      Alert.alert('Validation Error', firstErr || 'Please check required fields.');
      return;
    }

    const payload = buildVisiblePayload(entries, values);
    dispatch(
      addHouseholdDraft({
        ...payload,
        synced: false,
      }),
    );

    Alert.alert(
      getLabel('Saved Offline'),
      `Household record for BIN ${payload.bin} has been saved locally in Household Data.`,
      [
        {
          text: getLabel('Add Another'),
          onPress: () => loadInitialForm(),
        },
        {
          text: getLabel('Done'),
          onPress: () => navigation.goBack(),
        },
      ],
    );
  };

  const fieldConfig = useMemo(
    () => ({
      bin: {
        emptyOptionsMessage: 'No buildings are available.',
        onRetryEmpty: loadInitialForm,
      },
      containment_id: {
        renderAs: 'containment_cards',
        emptyOptionsMessage: refreshingBin
          ? 'Loading containments...'
          : binRefreshFailed
          ? 'Could not load containments. Select the BIN again to retry.'
          : 'No containment is connected to this building.',
      },
    }),
    [loadInitialForm, refreshingBin, binRefreshFailed],
  );

  return (
    <View style={styles.container}>
      <Header title={getLabel('Add Household')} />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading household form...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{loadError}</Text>
          <Button
            mode="contained"
            onPress={loadInitialForm}
            style={styles.retryBtn}
          >
            Retry
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {hasNoBuildings ? (
            <Banner
              visible
              actions={[
                {
                  label: 'Retry',
                  onPress: loadInitialForm,
                },
              ]}
              style={styles.banner}
            >
              No buildings are available. Please retry loading the form.
            </Banner>
          ) : null}

          {refreshingBin ? (
            <View style={styles.refreshRow}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.refreshText}>
                Updating options for BIN {values.bin}...
              </Text>
            </View>
          ) : null}

          {entries.map(entry => {
            // Only show Shared Containment section & field when a BIN is selected
            const isSharedContainmentEntry =
              entry.name === 'containment_id' ||
              entry.group_key === 'shared_containment' ||
              entry.section_title === 'Shared Containment';
            if (isSharedContainmentEntry && isEmptyValue(values.bin)) {
              return null;
            }
            return (
              <DynamicFieldRenderer
                key={entry.key}
                entry={entry}
                values={values}
                error={errors[entry.name]}
                onFieldChange={handleFieldChange}
                fieldConfig={fieldConfig}
              />
            );
          })}

          <View style={styles.actions}>
            <Button
              mode="outlined"
              disabled={submitting || refreshingBin || hasNoBuildings}
              onPress={handleSaveOffline}
              style={styles.offlineBtn}
              contentStyle={styles.submitBtnContent}
            >
              {getLabel('Save Offline')}
            </Button>
            <Button
              mode="contained"
              loading={submitting}
              disabled={submitting || refreshingBin || hasNoBuildings}
              onPress={handleSubmitHousehold}
              contentStyle={styles.submitBtnContent}
            >
              {getLabel('Submit Household')}
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

export default AddHouseholdScreen;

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
  banner: {
    marginBottom: 12,
    backgroundColor: '#FFF4E5',
  },
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#EEF2FA',
    borderRadius: 6,
    marginBottom: 12,
  },
  refreshText: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
  },
  actions: {
    marginTop: 20,
    marginBottom: 24,
    gap: 10,
  },
  offlineBtn: {
    borderColor: COLORS.primary,
  },
  submitBtnContent: {
    paddingVertical: 6,
  },
});
