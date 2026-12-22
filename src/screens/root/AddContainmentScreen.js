import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';
import { useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import DynamicFieldRenderer from '../../components/dynamic_form/DynamicFieldRenderer';
import { applyAnfContainmentRules } from '../../components/dynamic_form/anfRules';
import {
  applyFieldChange,
  buildVisiblePayload,
  initializeFormValues,
  normalizeFormEntries,
  validateForm,
} from '../../components/dynamic_form/formRules';
import {
  addContainmentToBuilding,
  getContainmentFormFields,
} from '../../service/building_service';
import { ROUTES } from '../../core/constants/routes';
import { COLORS, SPACINGS } from '../../core/theme';

/** Adds a containment to an existing building and resolves its ANF application. */
const AddContainmentScreen = ({ navigation, route }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;
  const { bin, application } = route.params;

  const [entries, setEntries] = useState([]);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadForm = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getContainmentFormFields();
      const formEntries = applyAnfContainmentRules(
        normalizeFormEntries(res.data),
        application.id,
      );
      setEntries(formEntries);
      setValues(initializeFormValues(formEntries));
      setErrors({});
    } catch (err) {
      setLoadError(
        err?.response?.data?.message || 'Failed to load the containment form.',
      );
    } finally {
      setLoading(false);
    }
  }, [application.id]);

  useEffect(() => {
    loadForm();
  }, [loadForm]);

  const handleFieldChange = useCallback(
    (fieldName, newValue, selectedOption = null) => {
      setValues(prev =>
        applyFieldChange(entries, prev, fieldName, newValue, selectedOption),
      );
      setErrors(prev => ({ ...prev, [fieldName]: undefined }));
    },
    [entries],
  );

  const handleSubmit = async () => {
    const { isValid, errors: validationErrors } = validateForm(entries, values);
    if (!isValid) {
      setErrors(validationErrors);
      Alert.alert('Validation Error', Object.values(validationErrors)[0]);
      return;
    }

    setSubmitting(true);
    try {
      // The server links the containment and resolves the application together
      await addContainmentToBuilding(bin, buildVisiblePayload(entries, values));
      Alert.alert(
        getLabel('ANF Resolved'),
        `Containment added to BIN ${bin} and linked to Application #${application.id}.`,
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
      );
    } catch (err) {
      const resData = err?.response?.data;
      if (err?.response?.status === 422 && resData?.errors) {
        const mapped = {};
        Object.entries(resData.errors).forEach(([field, msgs]) => {
          mapped[field] = [].concat(msgs)[0];
        });
        setErrors(mapped);
      }
      Alert.alert(
        getLabel('Could not add containment'),
        [resData?.message, resData?.error].filter(Boolean).join('\n') ||
          'Please check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header title={getLabel('Add Containment')} />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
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
          <Text style={styles.context}>
            {`BIN ${bin} · Application #${application.id}`}
          </Text>
          {entries.map(entry => (
            <DynamicFieldRenderer
              key={entry.key}
              entry={entry}
              values={values}
              error={errors[entry.name]}
              onFieldChange={handleFieldChange}
            />
          ))}
          <Button
            mode="contained"
            loading={submitting}
            disabled={submitting}
            onPress={handleSubmit}
            style={styles.submit}
            contentStyle={styles.submitContent}
          >
            {getLabel('Save & Resolve ANF')}
          </Button>
        </ScrollView>
      )}
    </View>
  );
};

export default AddContainmentScreen;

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
  errorText: {
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: 12,
  },
  scrollContent: {
    padding: SPACINGS.md,
    paddingBottom: 40,
  },
  context: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  submit: {
    marginTop: 20,
  },
  submitContent: {
    paddingVertical: 6,
  },
});
