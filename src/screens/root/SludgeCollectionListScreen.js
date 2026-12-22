import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Button,
  Chip,
  Divider,
  Searchbar,
  Subheading,
  Text,
} from 'react-native-paper';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import dayjs from 'dayjs';
import { useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import { ErrorMessage } from '../../components/errorComponent';
import { getAssessedSludgeApplications } from '../../service/sludge_service';
import { ROUTES } from '../../core/constants/routes';
import { COLORS, SPACINGS } from '../../core/theme';

const SludgeCard = ({ item, onOpenForm }) => {
  const [expanded, setExpanded] = useState(true);
  const appId = item?.application_id ?? item?.id;

  return (
    <View style={styles.card}>
      <Pressable
        style={styles.cardHeader}
        onPress={() => setExpanded(prev => !prev)}
      >
        <Icon name="file-document" color={COLORS.primary} size={22} />
        <Subheading style={styles.cardTitle} numberOfLines={1}>
          Application ID: #{appId ?? 'N/A'}
        </Subheading>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={22} />
      </Pressable>

      {expanded ? (
        <>
          <Divider style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>House Number: </Text>
            <Text style={styles.value}>{item?.house_number || 'N/A'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>BIN: </Text>
            <Text style={styles.value}>{item?.bin || 'N/A'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Ward: </Text>
            <Text style={styles.value}>{item?.ward || 'N/A'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Service Provider Contact: </Text>
            <Text style={styles.value}>
              {item?.service_provider_contact || 'N/A'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Vehicle Plate Number: </Text>
            <Text style={styles.value}>
              {item?.vehicle_license_plate_number || 'N/A'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Sludge Volume (m³): </Text>
            <Text style={styles.value}>
              {item?.volume_of_sludge ?? 'N/A'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Emptied Date: </Text>
            <Text style={styles.value}>
              {item?.emptied_date
                ? dayjs(item.emptied_date).format('DD MMMM YYYY')
                : 'N/A'}
            </Text>
          </View>
        </>
      ) : null}

      <Button
        mode="contained"
        icon="clipboard-text-outline"
        style={styles.openFormBtn}
        onPress={() => onOpenForm(item)}
      >
        Record Sludge Disposal
      </Button>
    </View>
  );
};

const SludgeCollectionListScreen = ({ navigation }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterByBin, setFilterByBin] = useState(true);
  const [filterByAppId, setFilterByAppId] = useState(true);

  const fetchApplications = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const res = await getAssessedSludgeApplications();
      const list = res?.data?.data?.applications || [];
      setApplications(Array.isArray(list) ? list : []);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setErrorMsg('You do not have permission to view Sludge Collections.');
      } else {
        setErrorMsg(
          err?.response?.data?.message ||
            'Failed to load sludge collection applications.',
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchApplications(false);
    }, [fetchApplications]),
  );

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return applications;
    }
    return applications.filter(app => {
      const binMatch =
        filterByBin && String(app?.bin || '').toLowerCase().includes(q);
      const idMatch =
        filterByAppId &&
        String(app?.application_id ?? app?.id ?? '')
          .toLowerCase()
          .includes(q);
      return binMatch || idMatch;
    });
  }, [applications, searchQuery, filterByBin, filterByAppId]);

  const handleOpenForm = item => {
    navigation.navigate(ROUTES.sludge_disposal_form, {
      applicationId: item?.application_id ?? item?.id,
      item,
    });
  };

  return (
    <View style={styles.container}>
      <Header title={getLabel('Sludge Collection List')} />

      <View style={styles.searchSection}>
        <Searchbar
          placeholder="Search by BIN, App. ID"
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchBar}
        />
        <View style={styles.chipsRow}>
          <Chip
            selected={filterByBin}
            onPress={() => setFilterByBin(v => !v)}
            style={filterByBin ? styles.chipActive : styles.chipInactive}
            textStyle={filterByBin ? styles.chipTextActive : undefined}
          >
            BIN
          </Chip>
          <Chip
            selected={filterByAppId}
            onPress={() => setFilterByAppId(v => !v)}
            style={filterByAppId ? styles.chipActive : styles.chipInactive}
            textStyle={filterByAppId ? styles.chipTextActive : undefined}
          >
            App. ID
          </Chip>
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.helperText}>Loading applications...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Button mode="contained" onPress={() => fetchApplications(false)}>
            Retry
          </Button>
        </View>
      ) : filteredApplications.length > 0 ? (
        <FlatList
          data={filteredApplications}
          keyExtractor={(item, idx) =>
            `${item?.application_id ?? item?.id ?? idx}`
          }
          renderItem={({ item }) => (
            <SludgeCard item={item} onOpenForm={handleOpenForm} />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchApplications(true)}
            />
          }
          contentContainerStyle={styles.listContent}
        />
      ) : (
        <ErrorMessage
          message={getLabel(
            'No suitable applications available for sludge collection.',
          )}
        />
      )}
    </View>
  );
};

export default SludgeCollectionListScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  searchSection: {
    paddingHorizontal: SPACINGS.sm,
    paddingTop: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.light,
  },
  searchBar: {
    elevation: 1,
    backgroundColor: '#F4F6FA',
    height: 44,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
  },
  chipInactive: {
    backgroundColor: '#E9EEF6',
  },
  chipTextActive: {
    color: COLORS.light,
  },
  listContent: {
    padding: SPACINGS.sm,
    paddingBottom: 30,
  },
  card: {
    padding: 12,
    marginBottom: 12,
    elevation: 2,
    borderRadius: 10,
    backgroundColor: COLORS.light,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardTitle: {
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
  },
  divider: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: 4,
  },
  label: {
    color: COLORS.darkGrey,
    fontWeight: '500',
  },
  value: {
    color: COLORS.text,
    fontWeight: '600',
  },
  openFormBtn: {
    marginTop: 12,
    borderRadius: 8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACINGS.lg,
  },
  helperText: {
    marginTop: 10,
    color: COLORS.darkGrey,
  },
  errorText: {
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: 12,
  },
});
