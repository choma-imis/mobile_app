import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  SafeAreaView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Button,
  Checkbox,
  Divider,
  HelperText,
  IconButton,
  RadioButton,
  Searchbar,
  Text,
  TextInput,
} from 'react-native-paper';
import DatePicker from 'react-native-date-picker';
import dayjs from 'dayjs';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import DocumentPicker from 'react-native-document-picker';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import { COLORS } from '../../core/theme';
import client from '../../axios';
import {
  evaluateCondition,
  getVisibleOptions,
  isEmptyValue,
} from './formRules';

const MAX_IMAGE_BYTES = 5120 * 1024; // 5,120 KB
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

const FieldLabel = ({ label, required }) => (
  <Text style={styles.fieldLabel}>
    {label}
    {required ? <Text style={styles.requiredStar}> *</Text> : null}
  </Text>
);

const StepperField = ({ field, value, onChange, error, isRequired }) => {
  const min = field.min !== undefined ? Number(field.min) : 1;
  const max = field.max !== undefined ? Number(field.max) : 999;
  const numericVal = isEmptyValue(value) ? min : Number(value);

  const decrement = () => {
    if (field.disabled) {
      return;
    }
    const next = Math.max(min, numericVal - 1);
    onChange(next);
  };

  const increment = () => {
    if (field.disabled) {
      return;
    }
    const next = Math.min(max, numericVal + 1);
    onChange(next);
  };

  return (
    <View style={styles.fieldWrapper}>
      <FieldLabel label={field.label} required={isRequired} />
      <View style={styles.stepperContainer}>
        <IconButton
          icon="minus"
          mode="outlined"
          disabled={field.disabled || numericVal <= min}
          onPress={decrement}
          size={20}
        />
        <Text style={styles.stepperValue}>{numericVal}</Text>
        <IconButton
          icon="plus"
          mode="outlined"
          disabled={field.disabled || numericVal >= max}
          onPress={increment}
          size={20}
        />
      </View>
      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

const SegmentedField = ({ field, value, options, onChange, error, isRequired }) => {
  const resolvedOptions =
    options && options.length > 0
      ? options
      : [
          { value: 1, label: 'Yes' },
          { value: 0, label: 'No' },
        ];

  const isSelected = optVal => {
    if (isEmptyValue(value)) {
      return false;
    }
    return String(value) === String(optVal);
  };

  return (
    <View style={styles.fieldWrapper}>
      <FieldLabel label={field.label} required={isRequired} />
      <View style={styles.segmentedRow}>
        {resolvedOptions.map((opt, idx) => {
          const active = isSelected(opt.value);
          return (
            <TouchableOpacity
              key={`${field.name}_${opt.value}_${idx}`}
              disabled={field.disabled}
              activeOpacity={0.75}
              onPress={() => {
                if (active && !isRequired) {
                  onChange(null, null);
                } else {
                  onChange(opt.value, opt);
                }
              }}
              style={[
                styles.segmentBtn,
                active && styles.segmentBtnActive,
                field.disabled && styles.disabledControl,
              ]}
            >
              <Text
                style={[
                  styles.segmentBtnText,
                  active && styles.segmentBtnTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

const SelectField = ({
  field,
  value,
  options,
  onChange,
  error,
  isRequired,
  pinnedOptionValue = null,
  allowManualEntry = false,
  emptyOptionsMessage = 'No options available',
  onRetryEmpty = null,
}) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [manualText, setManualText] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [remoteOptions, setRemoteOptions] = useState(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const remoteSeqRef = useRef(0);

  // Support `options_url` remote search when provided by the API
  useEffect(() => {
    if (!modalVisible || !field.options_url) {
      return;
    }
    const q = searchQuery.trim();
    if (!q) {
      setRemoteOptions(null);
      setRemoteLoading(false);
      return;
    }
    const seq = ++remoteSeqRef.current;
    const timer = setTimeout(async () => {
      setRemoteLoading(true);
      try {
        const searchParam = field.search_parameter || 'q';
        const res = await client.get(field.options_url, {
          params: { [searchParam]: q },
        });
        if (seq !== remoteSeqRef.current) {
          return;
        }
        const key = field.options_key || 'data';
        const list =
          (res?.data && Array.isArray(res.data[key]) && res.data[key]) ||
          (Array.isArray(res?.data?.options) && res.data.options) ||
          (Array.isArray(res?.data) && res.data) ||
          [];
        setRemoteOptions(list);
      } catch (err) {
        if (seq === remoteSeqRef.current) {
          setRemoteOptions(null);
        }
      } finally {
        if (seq === remoteSeqRef.current) {
          setRemoteLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [modalVisible, searchQuery, field.options_url, field.options_key, field.search_parameter]);

  const activeOptions = remoteOptions !== null ? remoteOptions : options;

  const selectedOption = useMemo(() => {
    if (isEmptyValue(value)) {
      return null;
    }
    return (
      activeOptions.find(o => String(o.value) === String(value)) ||
      options.find(o => String(o.value) === String(value)) ||
      null
    );
  }, [activeOptions, options, value]);

  // Keep populated value visible even if absent from active options list
  const displayValue = useMemo(() => {
    if (selectedOption) {
      // Labels can be numbers (e.g. wards), which TextInput shows as blank
      return String(selectedOption.label);
    }
    if (!isEmptyValue(value)) {
      return String(value);
    }
    return '';
  }, [selectedOption, value]);

  const filteredOptions = useMemo(() => {
    if (remoteOptions !== null) {
      if (pinnedOptionValue !== null) {
        const pinned = options.find(
          o => String(o.value) === String(pinnedOptionValue),
        );
        if (
          pinned &&
          !remoteOptions.some(o => String(o.value) === String(pinnedOptionValue))
        ) {
          return [...remoteOptions, pinned];
        }
      }
      return remoteOptions;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      // The list can hold thousands of entries, so keep the pinned one on top
      const isPinned = o => String(o.value) === String(pinnedOptionValue);
      return pinnedOptionValue === null
        ? options
        : [...options.filter(isPinned), ...options.filter(o => !isPinned(o))];
    }
    return options.filter(opt => {
      if (
        pinnedOptionValue !== null &&
        String(opt.value) === String(pinnedOptionValue)
      ) {
        return true;
      }
      const labelMatch = String(opt.label || '')
        .toLowerCase()
        .includes(q);
      const valMatch = String(opt.value || '')
        .toLowerCase()
        .includes(q);
      return labelMatch || valMatch;
    });
  }, [options, remoteOptions, searchQuery, pinnedOptionValue]);

  const isSearchable =
    Boolean(field.searchable) ||
    Boolean(field.options_url) ||
    options.length > 6 ||
    allowManualEntry;

  const handleSelect = opt => {
    setModalVisible(false);
    setSearchQuery('');
    setShowManualInput(false);
    onChange(opt.value, opt);
  };

  const handleApplyManual = () => {
    const trimmed = manualText.trim();
    if (!trimmed) {
      return;
    }
    setModalVisible(false);
    setSearchQuery('');
    setShowManualInput(false);
    setManualText('');
    onChange(trimmed, { value: trimmed, label: trimmed, isManual: true });
  };

  return (
    <View style={styles.fieldWrapper}>
      <TouchableOpacity
        disabled={field.disabled}
        activeOpacity={0.7}
        onPress={() => {
          setSearchQuery('');
          setShowManualInput(false);
          setModalVisible(true);
        }}
      >
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={`${field.label}${isRequired ? ' *' : ''}`}
            value={displayValue}
            placeholder={field.placeholder || `Select ${field.label}`}
            editable={false}
            disabled={field.disabled}
            error={Boolean(error)}
            right={<TextInput.Icon icon="chevron-down" />}
          />
        </View>
      </TouchableOpacity>

      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {field.label}
            </Text>
            <View style={styles.modalHeaderActions}>
              {!isRequired && !isEmptyValue(value) ? (
                <Button
                  compact
                  onPress={() => {
                    setModalVisible(false);
                    onChange(null, null);
                  }}
                >
                  Clear
                </Button>
              ) : null}
              <IconButton
                icon="close"
                onPress={() => setModalVisible(false)}
              />
            </View>
          </View>
          <Divider />

          {isSearchable ? (
            <Searchbar
              placeholder={`Search ${field.label}...`}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchBar}
            />
          ) : null}

          {allowManualEntry ? (
            <View style={styles.manualBox}>
              {!showManualInput ? (
                <Button
                  mode="outlined"
                  icon="pencil-plus-outline"
                  onPress={() => {
                    setManualText(searchQuery);
                    setShowManualInput(true);
                  }}
                >
                  {field.manual_entry_label || 'Enter new value manually'}
                </Button>
              ) : (
                <View style={styles.manualRow}>
                  <TextInput
                    mode="outlined"
                    dense
                    style={styles.manualInput}
                    placeholder={field.label}
                    value={manualText}
                    onChangeText={setManualText}
                    autoCapitalize="characters"
                  />
                  <Button mode="contained" onPress={handleApplyManual}>
                    Use
                  </Button>
                </View>
              )}
            </View>
          ) : null}

          {remoteLoading ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
            </View>
          ) : filteredOptions.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>{emptyOptionsMessage}</Text>
              {onRetryEmpty ? (
                <Button
                  mode="outlined"
                  style={styles.retryBtn}
                  onPress={() => {
                    setModalVisible(false);
                    onRetryEmpty();
                  }}
                >
                  Retry
                </Button>
              ) : null}
            </View>
          ) : (
            <FlatList
              data={filteredOptions}
              keyExtractor={(item, idx) => `${String(item.value)}_${idx}`}
              keyboardShouldPersistTaps="handled"
              ItemSeparatorComponent={Divider}
              renderItem={({ item }) => {
                const active =
                  !isEmptyValue(value) &&
                  String(item.value) === String(value);
                return (
                  <TouchableOpacity
                    style={[
                      styles.optionRow,
                      active && styles.optionRowActive,
                    ]}
                    onPress={() => handleSelect(item)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        active && styles.optionTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Icon
                      name={active ? 'radiobox-marked' : 'radiobox-blank'}
                      size={22}
                      color={active ? COLORS.primary : COLORS.lightGrey}
                    />
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const CheckboxListField = ({ field, value, options, onChange, error, isRequired }) => {
  const selectedIds = Array.isArray(value) ? value : [];

  const toggle = optVal => {
    if (field.disabled) {
      return;
    }
    const exists = selectedIds.some(v => String(v) === String(optVal));
    const next = exists
      ? selectedIds.filter(v => String(v) !== String(optVal))
      : [...selectedIds, optVal];
    onChange(next, null);
  };

  return (
    <View style={styles.fieldWrapper}>
      <FieldLabel label={field.label} required={isRequired} />
      {options.length === 0 ? (
        <View style={styles.emptyChecklist}>
          <Text style={styles.emptyText}>
            No households available for this building.
          </Text>
        </View>
      ) : (
        <View style={styles.checklistContainer}>
          {options.map((opt, idx) => {
            const checked = selectedIds.some(
              v => String(v) === String(opt.value),
            );
            return (
              <TouchableOpacity
                key={`${field.name}_${opt.value}_${idx}`}
                disabled={field.disabled}
                style={styles.checkboxRow}
                onPress={() => toggle(opt.value)}
              >
                <Checkbox
                  color={COLORS.primary}
                  status={checked ? 'checked' : 'unchecked'}
                  onPress={() => toggle(opt.value)}
                />
                <Text style={styles.checkboxLabel}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

const DateField = ({ field, value, onChange, error, isRequired }) => {
  const [open, setOpen] = useState(false);

  const parsedDate = useMemo(() => {
    if (!isEmptyValue(value)) {
      const d = dayjs(value);
      if (d.isValid()) {
        return d.toDate();
      }
    }
    return new Date();
  }, [value]);

  const maxDate =
    field.max === 'today' ||
    field.name === 'construction_year_containment' ||
    field.name === 'last_emptied_date' ||
    String(field.validation || '').includes('before_or_equal:today')
      ? new Date()
      : undefined;

  return (
    <View style={styles.fieldWrapper}>
      <TouchableOpacity
        disabled={field.disabled}
        activeOpacity={0.7}
        onPress={() => setOpen(true)}
      >
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={`${field.label}${isRequired ? ' *' : ''}`}
            value={!isEmptyValue(value) ? String(value) : ''}
            placeholder={field.placeholder || 'YYYY-MM-DD'}
            editable={false}
            disabled={field.disabled}
            error={Boolean(error)}
            right={<TextInput.Icon icon="calendar" />}
          />
        </View>
      </TouchableOpacity>
      {!isRequired && !isEmptyValue(value) && !field.disabled ? (
        <TouchableOpacity
          style={styles.clearLink}
          onPress={() => onChange(null, null)}
        >
          <Text style={styles.clearLinkText}>Clear date</Text>
        </TouchableOpacity>
      ) : null}
      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}

      <DatePicker
        modal
        mode="date"
        open={open}
        date={parsedDate}
        maximumDate={maxDate}
        onConfirm={selected => {
          setOpen(false);
          onChange(dayjs(selected).format('YYYY-MM-DD'), null);
        }}
        onCancel={() => setOpen(false)}
      />
    </View>
  );
};

const TimeField = ({ field, value, onChange, error, isRequired }) => {
  const [open, setOpen] = useState(false);
  const [hours, minutes] = isEmptyValue(value)
    ? []
    : String(value).split(':').map(Number);
  const date = isEmptyValue(value)
    ? new Date()
    : dayjs().hour(hours).minute(minutes).toDate();

  return (
    <View style={styles.fieldWrapper}>
      <TouchableOpacity
        disabled={field.disabled}
        activeOpacity={0.7}
        onPress={() => setOpen(true)}
      >
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={`${field.label}${isRequired ? ' *' : ''}`}
            value={isEmptyValue(value) ? '' : String(value)}
            editable={false}
            disabled={field.disabled}
            error={Boolean(error)}
            right={<TextInput.Icon icon="clock-outline" />}
          />
        </View>
      </TouchableOpacity>
      {error ? <HelperText type="error">{error}</HelperText> : null}

      <DatePicker
        modal
        mode="time"
        open={open}
        date={date}
        onConfirm={selected => {
          setOpen(false);
          onChange(dayjs(selected).format('HH:mm'), null);
        }}
        onCancel={() => setOpen(false)}
      />
    </View>
  );
};

// Extensions from a Laravel `mimes:` rule, or null when the field has none
const getAllowedExtensions = field =>
  String(field.validation || '')
    .match(/mimes:([^|]+)/)?.[1]
    .split(',') ?? null;

const FileField = ({ field, value, onChange, error, isRequired }) => {
  const isImageField =
    field.name.includes('pic') ||
    field.name.includes('photo') ||
    field.name.includes('image') ||
    String(field.accept || '').includes('image');

  const validateAndSetImage = response => {
    if (response.didCancel) {
      return;
    }
    if (response.errorCode) {
      Alert.alert('Image Error', response.errorMessage || 'Could not select image');
      return;
    }
    const asset = response.assets?.[0];
    if (!asset) {
      return;
    }
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
      Alert.alert(
        'File Too Large',
        'Image size must not exceed 5,120 KB (5 MB). Please choose a smaller image.',
      );
      return;
    }
    if (
      asset.type &&
      !ALLOWED_IMAGE_TYPES.includes(asset.type.toLowerCase())
    ) {
      Alert.alert(
        'Unsupported Format',
        'Only JPEG, PNG, or WebP images are accepted.',
      );
      return;
    }
    const allowed = getAllowedExtensions(field);
    const subtype = asset.type?.split('/')[1]?.toLowerCase();
    if (allowed && subtype && !allowed.includes(subtype)) {
      Alert.alert(
        'Unsupported Format',
        `${field.label} must be one of: ${allowed.join(', ')}.`,
      );
      return;
    }
    onChange(
      {
        uri: asset.uri,
        type: asset.type || 'image/jpeg',
        name: asset.fileName || `${field.name}.jpg`,
        fileSize: asset.fileSize,
      },
      null,
    );
  };

  const handlePickImage = () => {
    const pickerOpts = {
      mediaType: 'photo',
      cameraType: 'back',
      quality: 0.8,
      includeBase64: false,
    };
    Alert.alert(field.label, 'Choose image source', [
      {
        text: 'Rear Camera',
        onPress: () => launchCamera(pickerOpts, validateAndSetImage),
      },
      {
        text: 'Gallery',
        onPress: () => launchImageLibrary(pickerOpts, validateAndSetImage),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handlePickDocument = async () => {
    try {
      const res = await DocumentPicker.pickSingle({
        type: [DocumentPicker.types.allFiles],
      });
      onChange(
        {
          uri: res.uri,
          type: res.type || 'application/octet-stream',
          name: res.name || `${field.name}.kml`,
          fileSize: res.size,
        },
        null,
      );
    } catch (err) {
      if (!DocumentPicker.isCancel(err)) {
        Alert.alert('File Error', 'Could not select file.');
      }
    }
  };

  return (
    <View style={styles.fieldWrapper}>
      <FieldLabel label={field.label} required={isRequired} />
      {value && value.uri ? (
        <View style={styles.filePreviewBox}>
          {isImageField ? (
            <Image source={{ uri: value.uri }} style={styles.imagePreview} />
          ) : (
            <View style={styles.docPreview}>
              <Icon name="file-document-outline" size={28} color={COLORS.primary} />
              <Text style={styles.docName} numberOfLines={2}>
                {value.name || value.uri}
              </Text>
            </View>
          )}
          {!field.disabled ? (
            <View style={styles.fileActions}>
              <Button
                compact
                mode="outlined"
                onPress={isImageField ? handlePickImage : handlePickDocument}
              >
                Replace
              </Button>
              <Button
                compact
                textColor={COLORS.error}
                onPress={() => onChange(null, null)}
              >
                Remove
              </Button>
            </View>
          ) : null}
        </View>
      ) : (
        <Button
          mode="outlined"
          icon={isImageField ? 'camera' : 'file-upload-outline'}
          disabled={field.disabled}
          onPress={isImageField ? handlePickImage : handlePickDocument}
          style={styles.uploadBtn}
        >
          {isImageField ? `Add ${field.label}` : `Select ${field.label}`}
        </Button>
      )}
      {field.help_text ? (
        <HelperText type="info">{field.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

const ContainmentCardListField = ({
  field,
  value,
  options,
  onChange,
  error,
  isRequired,
  emptyOptionsMessage = 'No containment is connected to this building.',
}) => {
  return (
    <View style={styles.fieldWrapper}>
      <Text style={styles.containmentSubtext}>
        Select one containment associated with the selected BIN.
        {isRequired ? <Text style={styles.requiredStar}> *</Text> : null}
      </Text>

      {options.length === 0 ? (
        <View style={styles.emptyChecklist}>
          <Text style={styles.emptyText}>{emptyOptionsMessage}</Text>
        </View>
      ) : (
        <View style={styles.containmentCardsWrapper}>
          {options.map((opt, idx) => {
            const optVal = opt.value ?? opt.id;
            const selected =
              !isEmptyValue(value) && String(value) === String(optVal);
            const containmentType =
              opt.containment_type || opt.type || 'Not available';
            const size =
              opt.size !== null && opt.size !== undefined && opt.size !== ''
                ? String(opt.size)
                : 'Not available';
            const constructionDate =
              opt.construction_date || 'Not available';

            return (
              <TouchableOpacity
                key={`${String(optVal)}_${idx}`}
                disabled={field.disabled}
                activeOpacity={0.75}
                onPress={() => onChange(optVal, opt)}
                style={[
                  styles.containmentCard,
                  selected && styles.containmentCardSelected,
                ]}
              >
                <View style={styles.containmentCardHeader}>
                  <RadioButton
                    value={String(optVal)}
                    status={selected ? 'checked' : 'unchecked'}
                    color={COLORS.primary}
                    onPress={() => onChange(optVal, opt)}
                  />
                  <Text style={styles.containmentCardId}>
                    {opt.id || opt.label || optVal}
                  </Text>
                </View>
                <Divider style={styles.containmentDivider} />
                <View style={styles.containmentDetailBlock}>
                  <Text style={styles.containmentFieldLabel}>
                    Containment Type
                  </Text>
                  <Text style={styles.containmentFieldValue}>
                    {containmentType}
                  </Text>
                </View>
                <View style={styles.containmentMetaRow}>
                  <View style={styles.containmentMetaCol}>
                    <Text style={styles.containmentFieldLabel}>Size</Text>
                    <Text style={styles.containmentFieldValue}>{size}</Text>
                  </View>
                  <View style={styles.containmentMetaCol}>
                    <Text style={styles.containmentFieldLabel}>
                      Construction Date
                    </Text>
                    <Text style={styles.containmentFieldValue}>
                      {constructionDate}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
          {isEmptyValue(value) ? (
            <Text style={styles.noSelectionHint}>No containment selected</Text>
          ) : null}
        </View>
      )}

      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

export const DynamicFieldRenderer = ({
  entry,
  values,
  error,
  onFieldChange,
  fieldConfig = {},
}) => {
  if (!entry) {
    return null;
  }

  // Visibility check
  if (!evaluateCondition(entry.show_when, values)) {
    return null;
  }

  if (entry.type === 'section') {
    return (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{entry.section_title}</Text>
        <Divider style={styles.sectionDivider} />
      </View>
    );
  }

  if (entry.input_type === 'hidden') {
    return null;
  }

  const value = values[entry.name];
  const isRequired =
    Boolean(entry.required) ||
    (entry.required_when ? evaluateCondition(entry.required_when, values) : false);
  const visibleOptions = getVisibleOptions(entry, values);
  const extra = fieldConfig[entry.name] || {};

  const handleChange = (val, opt = null) => {
    onFieldChange(entry.name, val, opt);
  };

  if (entry.display === 'stepper') {
    return (
      <StepperField
        field={entry}
        value={value}
        onChange={val => handleChange(val, null)}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  if (entry.display === 'segmented') {
    return (
      <SegmentedField
        field={entry}
        value={value}
        options={visibleOptions}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  if (extra.renderAs === 'containment_cards') {
    return (
      <ContainmentCardListField
        field={entry}
        value={value}
        options={visibleOptions}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
        emptyOptionsMessage={extra.emptyOptionsMessage}
      />
    );
  }

  if (entry.input_type === 'option' || entry.input_type === 'select') {
    return (
      <SelectField
        field={entry}
        value={value}
        options={visibleOptions}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
        pinnedOptionValue={extra.pinnedOptionValue ?? null}
        allowManualEntry={
          Boolean(extra.allowManualEntry) || Boolean(entry.allow_manual_entry)
        }
        emptyOptionsMessage={extra.emptyOptionsMessage}
        onRetryEmpty={extra.onRetryEmpty}
      />
    );
  }

  if (entry.input_type === 'checkbox') {
    return (
      <CheckboxListField
        field={entry}
        value={value}
        options={visibleOptions}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  if (entry.input_type === 'date') {
    return (
      <DateField
        field={entry}
        value={value}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  if (entry.input_type === 'time') {
    return (
      <TimeField
        field={entry}
        value={value}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  if (entry.input_type === 'file' || entry.input_type === 'file_upload') {
    return (
      <FileField
        field={entry}
        value={value}
        onChange={handleChange}
        error={error}
        isRequired={isRequired}
      />
    );
  }

  // Default: text, tel, number, textarea, email
  const isNumber = entry.input_type === 'number';
  const isTel = entry.input_type === 'tel';
  const isMultiline =
    entry.input_type === 'textarea' || Boolean(entry.multiline);
  const keyboardType = isTel
    ? 'phone-pad'
    : isNumber
    ? 'decimal-pad'
    : entry.input_type === 'email'
    ? 'email-address'
    : 'default';

  const textValue =
    value === null || value === undefined ? '' : String(value);

  return (
    <View style={styles.fieldWrapper}>
      <TextInput
        mode="outlined"
        label={`${entry.label}${isRequired ? ' *' : ''}`}
        value={textValue}
        placeholder={entry.placeholder || ''}
        disabled={Boolean(entry.disabled)}
        editable={!entry.disabled}
        keyboardType={keyboardType}
        multiline={isMultiline}
        numberOfLines={isMultiline ? 3 : 1}
        error={Boolean(error)}
        onChangeText={txt => {
          if (isNumber) {
            // Keep string while typing decimals/negatives so user can type "-16.8" or "1.5"
            handleChange(txt === '' ? null : txt, null);
          } else {
            handleChange(txt, null);
          }
        }}
      />
      {entry.help_text ? (
        <HelperText type="info">{entry.help_text}</HelperText>
      ) : null}
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
};

export default DynamicFieldRenderer;

const styles = StyleSheet.create({
  sectionHeader: {
    marginTop: 18,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    marginBottom: 6,
  },
  sectionDivider: {
    height: 1.5,
    backgroundColor: COLORS.accent,
  },
  fieldWrapper: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.darkGrey,
    marginBottom: 6,
  },
  requiredStar: {
    color: COLORS.error,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.lightGrey,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: COLORS.light,
  },
  stepperValue: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.lightGrey,
    alignItems: 'center',
    backgroundColor: COLORS.light,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  segmentBtnTextActive: {
    color: COLORS.light,
  },
  disabledControl: {
    opacity: 0.5,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  searchBar: {
    margin: 12,
    elevation: 1,
    backgroundColor: '#F4F6FA',
  },
  manualBox: {
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manualInput: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  optionRowActive: {
    backgroundColor: '#EEF2FA',
  },
  optionText: {
    fontSize: 15,
    color: COLORS.text,
    flex: 1,
    marginRight: 12,
  },
  optionTextActive: {
    fontWeight: '700',
    color: COLORS.primary,
  },
  emptyBox: {
    padding: 28,
    alignItems: 'center',
  },
  emptyText: {
    color: COLORS.darkGrey,
    textAlign: 'center',
    fontSize: 14,
  },
  retryBtn: {
    marginTop: 12,
  },
  checklistContainer: {
    borderWidth: 1,
    borderColor: COLORS.lightGrey,
    borderRadius: 6,
    backgroundColor: COLORS.light,
    paddingVertical: 4,
  },
  emptyChecklist: {
    borderWidth: 1,
    borderColor: COLORS.lightGrey,
    borderRadius: 6,
    backgroundColor: '#FAFAFA',
    padding: 14,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  checkboxLabel: {
    fontSize: 15,
    color: COLORS.text,
    flex: 1,
  },
  clearLink: {
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  clearLinkText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
  filePreviewBox: {
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: 8,
    padding: 10,
    backgroundColor: COLORS.light,
  },
  imagePreview: {
    width: '100%',
    height: 180,
    borderRadius: 6,
    resizeMode: 'cover',
    marginBottom: 8,
  },
  docPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  docName: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  fileActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  uploadBtn: {
    borderStyle: 'dashed',
  },
  containmentSubtext: {
    fontSize: 13,
    color: COLORS.darkGrey,
    marginBottom: 8,
  },
  containmentCardsWrapper: {
    gap: 10,
  },
  containmentCard: {
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: 10,
    padding: 12,
    backgroundColor: COLORS.light,
  },
  containmentCardSelected: {
    borderColor: COLORS.primary,
    borderWidth: 2,
    backgroundColor: '#F2F6FC',
  },
  containmentCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  containmentCardId: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  containmentDivider: {
    marginBottom: 8,
  },
  containmentDetailBlock: {
    marginBottom: 8,
  },
  containmentFieldLabel: {
    fontSize: 12,
    color: COLORS.darkGrey,
  },
  containmentFieldValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 2,
  },
  containmentMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  containmentMetaCol: {
    flex: 1,
  },
  noSelectionHint: {
    fontSize: 12,
    color: COLORS.darkGrey,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
