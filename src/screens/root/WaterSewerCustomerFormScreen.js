import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Chip,
  ProgressBar,
  Text,
} from 'react-native-paper';
import { useSelector } from 'react-redux';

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
  getWaterSewerFormFields,
  saveWaterSewerCustomer,
} from '../../service/water_sewer_service';
import { ROUTES } from '../../core/constants/routes';
import { COLORS, SPACINGS } from '../../core/theme';

const NO_CUSTOMER_ID = '__no_customer_id__';

const SANITATION_CODE_TO_DESC = {
  '1': 'Septic Tank',
  '2': 'Improved Latrine',
  '3': 'Traditional',
  '4': 'Offsite/Sewer',
};

const SANITATION_DESC_TO_CODE = {
  'Septic Tank': '1',
  'Improved Latrine': '2',
  Traditional: '3',
  'Offsite/Sewer': '4',
};

/**
 * Ensures the two sanitation selectors remain editable even if prefilled,
 * and supplies fallback `set_fields` if not already present on options.
 */
const enrichWaterSewerEntries = entries =>
  entries.map(entry => {
    if (entry.type !== 'field') {
      return entry;
    }
    if (entry.name === 'bin') {
      // The building is chosen on the map
      return { ...entry, disabled: true };
    }
    if (entry.name === 'sanitation_type_code') {
      return {
        ...entry,
        disabled: false,
        options: (entry.options || []).map(opt => ({
          ...opt,
          set_fields: opt.set_fields || {
            sanitation_type_description:
              SANITATION_CODE_TO_DESC[String(opt.value)] || null,
          },
        })),
      };
    }
    if (entry.name === 'sanitation_type_description') {
      return {
        ...entry,
        disabled: false,
        options: (entry.options || []).map(opt => ({
          ...opt,
          set_fields: opt.set_fields || {
            sanitation_type_code:
              SANITATION_DESC_TO_CODE[String(opt.value)] || null,
          },
        })),
      };
    }
    return entry;
  });

const WaterSewerCustomerFormScreen = ({ navigation, route }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const { bin, lat, lng } = route?.params || {};

  const [step, setStep] = useState(1);
  const [entries, setEntries] = useState([]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshingCustomer, setRefreshingCustomer] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Track which fields the user manually edited so customer_id refreshes keep unrelated edits
  const userEditedFieldsRef = useRef(new Set());
  const requestSeqRef = useRef(0);

  const loadForm = useCallback(
    async ({
      customerId = null,
      isRefresh = false,
      extraParams = {},
    } = {}) => {
      const seq = ++requestSeqRef.current;
      if (isRefresh) {
        setRefreshingCustomer(true);
      } else {
        setLoading(true);
        setLoadError(null);
      }

      try {
        const params = {
          bin: bin ? String(bin) : undefined,
          lat: lat !== null && lat !== undefined ? lat : undefined,
          lng: lng !== null && lng !== undefined ? lng : undefined,
          ...(customerId ? { customer_id: customerId } : {}),
          ...extraParams,
        };

        const res = await getWaterSewerFormFields(params);
        if (seq !== requestSeqRef.current) {
          return;
        }

        const normalized = enrichWaterSewerEntries(
          normalizeFormEntries(res.data),
        );
        setEntries(normalized);

        if (!isRefresh) {
          const initial = initializeFormValues(normalized);
          if (bin) {
            initial.bin = String(bin);
          }
          setValues(initial);
          setErrors({});
        } else {
          // Merge server autofill values while preserving unrelated user edits
          setValues(prev => {
            const next = { ...prev };
            normalized.forEach(entry => {
              if (entry.type !== 'field') {
                return;
              }
              if (entry.name === 'bin' && bin) {
                next.bin = String(bin);
                return;
              }
              if (entry.name === 'customer_id') {
                next.customer_id =
                  entry.value !== undefined && entry.value !== null
                    ? entry.value
                    : customerId;
                return;
              }
              const isEditedByUser = userEditedFieldsRef.current.has(
                entry.name,
              );
              const serverControlled =
                entry.prefilled === true ||
                entry.disabled === true ||
                entry.group_key === 'customer_and_building';

              if (serverControlled || !isEditedByUser) {
                if (entry.value !== undefined) {
                  next[entry.name] = entry.value;
                }
              }
            });
            return runDerivedUpdates(normalized, next, 'customer_id', {});
          });
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) {
          return;
        }
        const status = err?.response?.status;
        if (status === 404) {
          Alert.alert(
            'Building Not Found',
            err?.response?.data?.message ||
              'The selected BIN could not be resolved. Please choose another building on the map.',
            [{ text: 'Back to Map', onPress: () => navigation.goBack() }],
          );
          return;
        }
        const msg =
          err?.response?.data?.message ||
          'Failed to load Water & Sewer customer form.';
        if (isRefresh) {
          Alert.alert('Autofill Error', msg);
        } else {
          setLoadError(msg);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshingCustomer(false);
        }
      }
    },
    [bin, lat, lng, navigation],
  );

  useEffect(() => {
    loadForm({ isRefresh: false });
  }, [loadForm]);

  const handleFieldChange = useCallback(
    (fieldName, newValue, selectedOption = null) => {
      userEditedFieldsRef.current.add(fieldName);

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

      // When user selects a Customer ID option (existing meter, __no_customer_id__, or manual),
      // refresh form-fields with original bin & coordinate context + customer_id
      if (fieldName === 'customer_id' && !isEmptyValue(newValue)) {
        loadForm({ customerId: String(newValue), isRefresh: true });
      }
    },
    [entries, loadForm],
  );

  const stepEntries = useMemo(() => {
    return entries.filter(entry => {
      if (entry.step !== undefined && entry.step !== null) {
        return Number(entry.step) === step;
      }
      // Fallback grouping if step missing on an entry
      if (entry.type === 'section') {
        const isStep2Heading =
          String(entry.section_title || '')
            .toLowerCase()
            .includes('step 2') || entry.display_submit_button === true;
        return step === 2 ? isStep2Heading : !isStep2Heading;
      }
      if (entry.name === 'piped_household_ids') {
        return step === 2;
      }
      return step === 1;
    });
  }, [entries, step]);

  const handleNextStep = () => {
    const { isValid, errors: stepErrors } = validateForm(entries, values, {
      step: 1,
    });
    if (!isValid) {
      setErrors(stepErrors);
      const firstErr = Object.values(stepErrors)[0];
      Alert.alert('Check Step 1', firstErr || 'Please complete required fields.');
      return;
    }
    setStep(2);
  };

  const executeSave = async () => {
    const { isValid, errors: allErrors } = validateForm(entries, values);
    if (!isValid) {
      setErrors(allErrors);
      const firstErrField = Object.keys(allErrors)[0];
      const errEntry = entries.find(
        e => e.type === 'field' && e.name === firstErrField,
      );
      if (errEntry && Number(errEntry.step) === 1 && step !== 1) {
        setStep(1);
      }
      Alert.alert(
        'Validation Error',
        allErrors[firstErrField] || 'Please fix the highlighted fields.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const visiblePayload = buildVisiblePayload(entries, values);

      // Normalize numeric coordinates & zone_code cleanly while preserving strings
      const payload = {};
      Object.entries(visiblePayload).forEach(([k, v]) => {
        if (k === 'piped_household_ids') {
          payload[k] = Array.isArray(v) ? v : [];
          return;
        }
        if (v === '' || v === undefined) {
          payload[k] = null;
          return;
        }
        if ((k === 'lat' || k === 'lng') && v !== null) {
          const n = Number(v);
          payload[k] = Number.isFinite(n) ? n : null;
          return;
        }
        payload[k] = v;
      });

      // Ensure read-only BIN is always included
      if (bin && !payload.bin) {
        payload.bin = String(bin);
      }

      const res = await saveWaterSewerCustomer(payload);
      const saved = res?.data?.data || {};
      const viewPath = saved.view_path || null;

      Alert.alert(
        getLabel('Customer Saved'),
        res?.data?.message || 'Water & Sewer customer created successfully.',
        [
          ...(viewPath
            ? [
                {
                  text: getLabel('View Record'),
                  onPress: () =>
                    navigation.navigate(ROUTES.water_sewer_customers, {
                      openViewPath: viewPath,
                    }),
                },
              ]
            : []),
          {
            text: getLabel('Done'),
            onPress: () => navigation.navigate(ROUTES.water_sewer_customers),
          },
        ],
      );
    } catch (err) {
      const status = err?.response?.status;
      const resData = err?.response?.data;

      if (status === 409) {
        Alert.alert(
          'Customer Not Saved',
          resData?.message ||
            'This customer conflicts with an existing record.',
        );
      } else if (status === 422) {
        if (resData?.errors) {
          const mapped = {};
          Object.entries(resData.errors).forEach(([field, msgs]) => {
            mapped[field] = Array.isArray(msgs) ? msgs[0] : String(msgs);
          });
          setErrors(mapped);
          const firstField = Object.keys(mapped)[0];
          const errEntry = entries.find(
            e => e.type === 'field' && e.name === firstField,
          );
          if (errEntry && Number(errEntry.step) === 1 && step !== 1) {
            setStep(1);
          }
        }
        Alert.alert(
          'Validation Failed',
          resData?.message || 'Please review the highlighted fields.',
        );
      } else if (status === 403) {
        Alert.alert(
          'Permission Denied',
          resData?.message ||
            'Your signed-in account does not have permission to create customers.',
        );
      } else {
        const isNoMeterSave = values.customer_id === NO_CUSTOMER_ID;
        if (isNoMeterSave) {
          Alert.alert(
            'Outcome Uncertain',
            'The save request for a customer without a meter did not complete normally. Its outcome is uncertain — retrying may create a second record. Check the customer list before submitting again.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Retry Anyway', onPress: () => executeSave() },
            ],
          );
        } else {
          Alert.alert(
            'Save Failed',
            resData?.message ||
              'Network or server error occurred. Your form values have been preserved.',
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fieldConfig = useMemo(
    () => ({
      customer_id: {
        pinnedOptionValue: NO_CUSTOMER_ID,
        allowManualEntry: true,
        emptyOptionsMessage:
          'No matching meters found. You can select "No customer ID available" or enter a new meter manually.',
      },
      water_pipe_id: {
        emptyOptionsMessage: 'No water pipe codes available.',
      },
      watersupply_pipe_code: {
        emptyOptionsMessage: 'No water pipe codes available.',
      },
      sewer_code: {
        emptyOptionsMessage: 'No sewer codes available.',
      },
    }),
    [],
  );

  return (
    <View style={styles.container}>
      <Header title={getLabel('Water & Sewer Customer')} />

      <View style={styles.stepBar}>
        <View style={styles.stepChipsRow}>
          <Chip
            selected={step === 1}
            mode={step === 1 ? 'flat' : 'outlined'}
            onPress={() => setStep(1)}
            style={step === 1 ? styles.activeChip : styles.inactiveChip}
            textStyle={step === 1 ? styles.activeChipText : undefined}
          >
            1. Customer & Building
          </Chip>
          <Chip
            selected={step === 2}
            mode={step === 2 ? 'flat' : 'outlined'}
            onPress={handleNextStep}
            style={step === 2 ? styles.activeChip : styles.inactiveChip}
            textStyle={step === 2 ? styles.activeChipText : undefined}
          >
            2. Households
          </Chip>
        </View>
        <ProgressBar
          progress={step === 1 ? 0.5 : 1}
          color={COLORS.primary}
          style={styles.progress}
        />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading customer form...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{loadError}</Text>
          <Button
            mode="contained"
            onPress={() => loadForm({ isRefresh: false })}
          >
            Retry
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {refreshingCustomer ? (
            <View style={styles.refreshBanner}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.refreshText}>
                Updating customer autofill...
              </Text>
            </View>
          ) : null}

          {stepEntries.map(entry => (
            <DynamicFieldRenderer
              key={entry.key}
              entry={entry}
              values={values}
              error={errors[entry.name]}
              onFieldChange={handleFieldChange}
              fieldConfig={fieldConfig}
            />
          ))}

          <View style={styles.footerActions}>
            {step === 1 ? (
              <Button
                mode="contained"
                icon="arrow-right"
                contentStyle={styles.nextBtnContent}
                disabled={refreshingCustomer}
                onPress={handleNextStep}
              >
                Next: Households
              </Button>
            ) : (
              <View style={styles.step2Buttons}>
                <Button
                  mode="outlined"
                  disabled={submitting}
                  onPress={() => setStep(1)}
                  style={styles.backBtn}
                >
                  Back
                </Button>
                <Button
                  mode="contained"
                  loading={submitting}
                  disabled={submitting || refreshingCustomer}
                  onPress={executeSave}
                  style={styles.submitBtn}
                  contentStyle={styles.submitBtnContent}
                >
                  {getLabel('Submit')}
                </Button>
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
};

export default WaterSewerCustomerFormScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  stepBar: {
    paddingHorizontal: SPACINGS.md,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: '#F5F7FB',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#DCE2EE',
  },
  stepChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  activeChip: {
    backgroundColor: COLORS.primary,
  },
  inactiveChip: {
    backgroundColor: COLORS.light,
  },
  activeChipText: {
    color: COLORS.light,
  },
  progress: {
    height: 4,
    borderRadius: 2,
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
  scrollContent: {
    padding: SPACINGS.md,
    paddingBottom: 40,
  },
  refreshBanner: {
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
  footerActions: {
    marginTop: 20,
    marginBottom: 24,
  },
  nextBtnContent: {
    flexDirection: 'row-reverse',
    paddingVertical: 6,
  },
  step2Buttons: {
    flexDirection: 'row',
    gap: 10,
  },
  backBtn: {
    flex: 1,
  },
  submitBtn: {
    flex: 2,
  },
  submitBtnContent: {
    paddingVertical: 4,
  },
});
