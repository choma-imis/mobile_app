import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';
import { useSelector } from 'react-redux';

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
import { applyEmptyingRules } from '../../components/dynamic_form/emptyingFormRules';
import {
  getEmptyingFormFields,
  saveEmptyingServiceAPI,
} from '../../service/supervisor_service';
import { endTimeFor, getDefaultTimes } from '../../helpers/emptyingTimes';
import { COLORS, SPACINGS } from '../../core/theme';

const EmptyingSubmissionScreen = ({ navigation, route }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const applicationId = route.params.item.id;

  const [entries, setEntries] = useState([]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // Until the user picks an end time, it follows the start time
  const endTimePickedRef = useRef(false);

  const loadForm = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getEmptyingFormFields(applicationId);
      const formEntries = applyEmptyingRules(normalizeFormEntries(res.data));
      setEntries(formEntries);
      setValues({ ...initializeFormValues(formEntries), ...getDefaultTimes() });
      endTimePickedRef.current = false;
      setErrors({});
    } catch (err) {
      setLoadError(
        err?.response?.data?.message ||
          'Failed to load the emptying form.',
      );
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    loadForm();
  }, [loadForm]);

  const handleFieldChange = useCallback(
    (fieldName, newValue, selectedOption = null) => {
      if (fieldName === 'end_time') {
        endTimePickedRef.current = true;
      }
      setValues(prev => {
        const next = applyFieldChange(
          entries,
          prev,
          fieldName,
          newValue,
          selectedOption,
        );
        return fieldName === 'start_time' && !endTimePickedRef.current
          ? { ...next, end_time: endTimeFor(newValue) }
          : next;
      });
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
      const formData = new FormData();
      Object.entries(buildVisiblePayload(entries, values)).forEach(
        ([key, val]) => {
          if (isEmptyValue(val)) {
            return;
          }
          formData.append(
            key,
            val.uri
              ? { uri: val.uri, type: val.type, name: val.name }
              : String(val).trim(),
          );
        },
      );
      const res = await saveEmptyingServiceAPI(formData);
      Alert.alert(
        getLabel('Success'),
        res?.data?.message || 'Emptying service saved successfully.',
        [{ text: getLabel('OK'), onPress: () => navigation.goBack() }],
      );
    } catch (err) {
      const status = err?.response?.status;
      const resData = err?.response?.data;
      if (status === 422 && resData?.errors) {
        const mapped = {};
        Object.entries(resData.errors).forEach(([k, msgs]) => {
          mapped[k] = Array.isArray(msgs) ? msgs[0] : String(msgs);
        });
        setErrors(mapped);
        Alert.alert(
          'Validation Failed',
          resData.message || 'Please review the highlighted fields.',
        );
      } else {
        Alert.alert(
          'Error',
          resData?.message || 'Could not save the emptying record.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title={`${getLabel('Emptying Service')} #${applicationId}`}
      />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading emptying form...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{loadError}</Text>
          <Button mode="contained" onPress={loadForm}>
            Retry
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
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
              {getLabel('Submit')}
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

export default EmptyingSubmissionScreen;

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
  scrollContent: {
    padding: SPACINGS.md,
    paddingBottom: 40,
  },
  actions: {
    marginTop: 20,
    marginBottom: 24,
  },
  submitBtnContent: {
    paddingVertical: 6,
  },
});
