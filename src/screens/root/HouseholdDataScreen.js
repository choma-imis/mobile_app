import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  Button,
  Caption,
  Card,
  Chip,
  Divider,
  IconButton,
  Text,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import { ErrorMessage } from '../../components/errorComponent';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import {
  markHouseholdDraftSynced,
  removeHouseholdDraft,
} from '../../store/slices/map.slice';
import { storeHousehold } from '../../service/household_service';
import { COLORS, SPACINGS } from '../../core/theme';

const DetailRow = ({ label, value }) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const display =
    typeof value === 'object' && value.uri
      ? value.name || 'Attached photo'
      : String(value);
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{display}</Text>
    </View>
  );
};

const HouseholdDataScreen = () => {
  const dispatch = useDispatch();
  const { contentsLabel } = useSelector(state => state.auth);
  const { householdsData = [] } = useSelector(state => state.map);
  const getLabel = key => contentsLabel?.[key] || key;

  const [uploading, setUploading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);

  const handleDelete = index => {
    Alert.alert(
      getLabel('Confirm delete'),
      getLabel('Are you sure you want to delete this saved household record?'),
      [
        { text: getLabel('CANCEL'), style: 'cancel' },
        {
          text: getLabel('DELETE'),
          style: 'destructive',
          onPress: () => dispatch(removeHouseholdDraft(index)),
        },
      ],
    );
  };

  const handleUpload = async (item, index) => {
    setUploading(true);
    try {
      const formData = new FormData();
      Object.entries(item).forEach(([key, val]) => {
        if (
          val === null ||
          val === undefined ||
          val === '' ||
          key === 'created_date' ||
          key === 'synced' ||
          key === 'household_code' ||
          key === 'total_population'
        ) {
          return;
        }
        if (typeof val === 'object' && val.uri) {
          formData.append(key, {
            uri: val.uri,
            type: val.type || 'image/jpeg',
            name: val.name || `${key}.jpg`,
          });
        } else if (Array.isArray(val)) {
          val.forEach(v => formData.append(`${key}[]`, String(v)));
        } else {
          formData.append(key, String(val).trim());
        }
      });

      const res = await storeHousehold(formData);
      const createdCode =
        res?.data?.data?.household_code || res?.data?.household_code || null;

      dispatch(
        markHouseholdDraftSynced({
          index,
          household_code: createdCode,
        }),
      );

      Alert.alert(
        getLabel('Uploaded'),
        createdCode
          ? `Household uploaded successfully.\nHH Code: ${createdCode}`
          : res?.data?.message || 'Household uploaded successfully.',
      );
    } catch (err) {
      const resData = err?.response?.data;
      Alert.alert(
        getLabel('Upload Failed'),
        resData?.message ||
          'Could not upload household record. Check your connection and try again.',
      );
    } finally {
      setUploading(false);
    }
  };

  const renderItem = ({ item, index }) => {
    const isSynced = Boolean(item?.synced);
    return (
      <Card style={styles.card} mode="elevated">
        <Card.Content>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item?.household_head_name || 'Unnamed Household'}
            </Text>
            <Chip
              compact
              style={isSynced ? styles.syncedChip : styles.offlineChip}
              textStyle={isSynced ? styles.syncedChipText : styles.offlineChipText}
            >
              {isSynced ? 'Synced' : 'Offline Draft'}
            </Chip>
          </View>

          <Caption>BIN</Caption>
          <Text style={styles.cardValue}>{item?.bin || 'N/A'}</Text>

          {item?.household_code ? (
            <>
              <Caption>HH Code</Caption>
              <Text style={styles.cardValue}>{item.household_code}</Text>
            </>
          ) : null}

          <Caption>Population (M / F / Total)</Caption>
          <Text style={styles.cardValue}>
            {`${item?.male_population ?? 0} / ${item?.female_population ?? 0} / ${
              item?.total_population ??
              Number(item?.male_population ?? 0) +
                Number(item?.female_population ?? 0)
            }`}
          </Text>

          <Caption>Saved Date</Caption>
          <Text style={styles.cardValue}>{item?.created_date || 'N/A'}</Text>
        </Card.Content>

        <Divider style={styles.divider} />

        <View style={styles.actionsRow}>
          <Button
            compact
            mode="outlined"
            onPress={() => handleDelete(index)}
            textColor={COLORS.error}
          >
            {getLabel('Delete')}
          </Button>
          <Button
            compact
            mode="outlined"
            onPress={() => setSelectedRecord(item)}
          >
            {getLabel('View')}
          </Button>
          {!isSynced ? (
            <Button
              compact
              mode="contained"
              onPress={() => handleUpload(item, index)}
            >
              {getLabel('Upload')}
            </Button>
          ) : null}
        </View>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <Header title={getLabel('Household Data')} />
      <LoadingSpinner isVisible={uploading} title="Uploading" />

      {householdsData.length > 0 ? (
        <FlatList
          data={householdsData}
          keyExtractor={(_, idx) => `hh_${idx}`}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <ErrorMessage
          message={getLabel('No household data stored in this device')}
        />
      )}

      <Modal
        visible={Boolean(selectedRecord)}
        animationType="slide"
        onRequestClose={() => setSelectedRecord(null)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Saved Household Details</Text>
            <IconButton
              icon="close"
              onPress={() => setSelectedRecord(null)}
            />
          </View>
          <Divider />
          {selectedRecord ? (
            <ScrollView contentContainerStyle={styles.detailScroll}>
              <DetailRow label="BIN" value={selectedRecord.bin} />
              <DetailRow
                label="HH Code"
                value={selectedRecord.household_code}
              />
              <DetailRow
                label="Number of Households"
                value={selectedRecord.household_count}
              />
              <DetailRow
                label="Household Head"
                value={selectedRecord.household_head_name}
              />
              <DetailRow
                label="Head Gender"
                value={selectedRecord.household_head_gender}
              />
              <DetailRow
                label="Male Population"
                value={selectedRecord.male_population}
              />
              <DetailRow
                label="Female Population"
                value={selectedRecord.female_population}
              />
              <DetailRow
                label="Total Population"
                value={selectedRecord.total_population}
              />
              <DetailRow
                label="Differently Abled Population"
                value={selectedRecord.differently_abled_population}
              />
              <DetailRow
                label="Presence of Toilet"
                value={
                  selectedRecord.presence_of_toilet === 1 ||
                  selectedRecord.presence_of_toilet === '1'
                    ? 'Yes'
                    : selectedRecord.presence_of_toilet === 0 ||
                      selectedRecord.presence_of_toilet === '0'
                    ? 'No'
                    : null
                }
              />
              <DetailRow
                label="Containment ID"
                value={selectedRecord.containment_id}
              />
              <DetailRow
                label="Containment Volume (m³)"
                value={selectedRecord.volume_containment}
              />
              <DetailRow
                label="Sewer Code"
                value={selectedRecord.sewer_code}
              />
              <DetailRow
                label="Drain Code"
                value={selectedRecord.drain_code}
              />
              <DetailRow
                label="Saved Date"
                value={selectedRecord.created_date}
              />
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
};

export default HouseholdDataScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  listContent: {
    padding: SPACINGS.sm,
    paddingBottom: 32,
  },
  card: {
    marginBottom: 12,
    backgroundColor: COLORS.light,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  cardValue: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 4,
  },
  syncedChip: {
    backgroundColor: '#E6F4EA',
  },
  syncedChipText: {
    color: '#137333',
    fontSize: 12,
  },
  offlineChip: {
    backgroundColor: '#FEF3C7',
  },
  offlineChipText: {
    color: '#92400E',
    fontSize: 12,
  },
  divider: {
    marginTop: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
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
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  detailScroll: {
    padding: SPACINGS.md,
    paddingBottom: 32,
  },
  detailRow: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E0E4EC',
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.darkGrey,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 15,
    color: COLORS.text,
  },
});
