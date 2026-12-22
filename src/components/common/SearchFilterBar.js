import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, Searchbar } from 'react-native-paper';
import { useSelector } from 'react-redux';

import { COLORS } from '../../core/theme';

const ANF_RED = '#B42318';

const SearchFilterBar = ({
  fields,
  query,
  onChangeQuery,
  activeFields,
  onChangeFields,
  anfOnly,
  anfCount,
  onToggleAnf,
}) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const toggleField = key => {
    const next = activeFields.includes(key)
      ? activeFields.filter(k => k !== key)
      : [...activeFields, key];
    // Searching no field at all would never match anything
    if (next.length > 0) {
      onChangeFields(next);
    }
  };

  const activeLabels = fields
    .filter(f => activeFields.includes(f.key))
    .map(f => getLabel(f.label))
    .join(', ');

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder={`${getLabel('Search by')} ${activeLabels}`}
        value={query}
        onChangeText={onChangeQuery}
        style={styles.search}
        autoCorrect={false}
      />
      <View style={styles.chips}>
        {fields.map(({ key, label }) => {
          const active = activeFields.includes(key);
          return (
            <Chip
              key={key}
              compact
              icon={active ? 'check' : undefined}
              onPress={() => toggleField(key)}
              style={active ? styles.chipActive : styles.chip}
              textStyle={active ? styles.chipTextActive : undefined}
              theme={active ? ACTIVE_CHIP_THEME : undefined}
            >
              {getLabel(label)}
            </Chip>
          );
        })}
        <View style={styles.separator} />
        <Chip
          compact
          icon={anfOnly ? 'flag' : 'flag-outline'}
          onPress={onToggleAnf}
          style={anfOnly ? styles.anfActive : styles.anf}
          textStyle={anfOnly ? styles.chipTextActive : styles.anfText}
          theme={anfOnly ? ACTIVE_CHIP_THEME : ANF_CHIP_THEME}
        >
          {`ANF (${anfCount})`}
        </Chip>
      </View>
    </View>
  );
};

export default SearchFilterBar;

// Paper takes the chip's icon colour from the theme
const ACTIVE_CHIP_THEME = {
  colors: { primary: COLORS.light, onSecondaryContainer: COLORS.light },
};
const ANF_CHIP_THEME = {
  colors: { primary: ANF_RED, onSecondaryContainer: ANF_RED },
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  search: {
    backgroundColor: COLORS.light,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    backgroundColor: COLORS.light,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
  },
  chipTextActive: {
    color: COLORS.light,
  },
  separator: {
    width: 1,
    height: 20,
    backgroundColor: COLORS.lightGrey,
  },
  anf: {
    backgroundColor: '#FDECEC',
  },
  anfActive: {
    backgroundColor: ANF_RED,
  },
  anfText: {
    color: ANF_RED,
  },
});
