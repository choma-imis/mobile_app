import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Divider,
  FAB,
  IconButton,
  Searchbar,
  Text,
} from 'react-native-paper';
import { useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import { ROUTES } from '../../core/constants/routes';
import { COLORS, SPACINGS } from '../../core/theme';
import {
  getWaterSewerCustomerDetail,
  getWaterSewerCustomers,
} from '../../service/water_sewer_service';

const DetailRow = ({ label, value }) => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const display = Array.isArray(value)
    ? value.length > 0
      ? value.join(', ')
      : 'None'
    : String(value);
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{display}</Text>
    </View>
  );
};

const WaterSewerCustomersScreen = ({ navigation, route }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;

  const [customers, setCustomers] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Detail modal state
  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [detailRecord, setDetailRecord] = useState(null);
  const [detailViewPath, setDetailViewPath] = useState(null);

  const fetchCustomers = useCallback(
    async ({ pageNum = 1, q = activeQuery, append = false } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else if (pageNum === 1 && customers.length > 0) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      try {
        const res = await getWaterSewerCustomers({
          page: pageNum,
          per_page: 25,
          q,
        });
        const items = Array.isArray(res?.data?.data) ? res.data.data : [];
        const meta = res?.data?.meta || {};

        setCustomers(prev => (append ? [...prev, ...items] : items));
        setPage(pageNum);
        setHasMore(Boolean(meta.has_more));
      } catch (err) {
        const status = err?.response?.status;
        if (status === 403) {
          setErrorMsg('Viewing customer records requires permission.');
        } else {
          setErrorMsg(
            err?.response?.data?.message ||
              'Failed to load customer records. Please try again.',
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [activeQuery, customers.length],
  );

  useEffect(() => {
    fetchCustomers({ pageNum: 1, q: activeQuery, append: false });
  }, [activeQuery]);

  const openCustomerDetail = useCallback(async viewPath => {
    if (!viewPath) {
      Alert.alert(
        'Unavailable',
        'Detailed view is not available for this legacy record.',
      );
      return;
    }
    setDetailViewPath(viewPath);
    setDetailVisible(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetailRecord(null);

    try {
      const res = await getWaterSewerCustomerDetail(viewPath);
      setDetailRecord(res?.data?.data || res?.data || null);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setDetailError('Viewing customer records requires permission.');
      } else if (status === 404) {
        setDetailError('Customer record could not be found.');
      } else {
        setDetailError(
          err?.response?.data?.message ||
            'Failed to load customer details. Please try again.',
        );
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Open detail automatically if navigated back from save with `openViewPath`
  useEffect(() => {
    const incomingPath = route?.params?.openViewPath;
    if (incomingPath) {
      openCustomerDetail(incomingPath);
      fetchCustomers({ pageNum: 1, q: activeQuery, append: false });
      navigation.setParams({ openViewPath: undefined });
    }
  }, [route?.params?.openViewPath]);

  const handleSearchSubmit = () => {
    setActiveQuery(searchQuery.trim());
  };

  const handleLoadMore = () => {
    if (!loadingMore && hasMore) {
      fetchCustomers({ pageNum: page + 1, q: activeQuery, append: true });
    }
  };

  const renderCard = ({ item }) => {
    const displayId = item.customer_id || item.meter_no || 'No Customer ID';
    return (
      <Card style={styles.card} mode="elevated">
        <Card.Content>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardName} numberOfLines={1}>
              {item.name || 'Unnamed Customer'}
            </Text>
            {item.type ? (
              <Chip compact style={styles.typeChip} textStyle={styles.typeChipText}>
                {item.type}
              </Chip>
            ) : null}
          </View>

          <Text style={styles.cardMeta}>Customer / Meter ID: {displayId}</Text>
          {item.bin ? <Text style={styles.cardMeta}>BIN: {item.bin}</Text> : null}
          {item.address ? (
            <Text style={styles.cardMeta} numberOfLines={2}>
              Address: {item.address}
            </Text>
          ) : null}
        </Card.Content>
        <Card.Actions style={styles.cardActions}>
          <Button
            mode="outlined"
            compact
            disabled={!item.view_path}
            onPress={() => openCustomerDetail(item.view_path)}
          >
            {item.view_path ? getLabel('View') : 'No Detail View'}
          </Button>
        </Card.Actions>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <Header title={getLabel('Water & Sewer Customers')} />

      <View style={styles.searchRow}>
        <Searchbar
          placeholder="Search ID, meter, name, or address..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          onSubmitEditing={handleSearchSubmit}
          onClearIconPress={() => {
            setSearchQuery('');
            setActiveQuery('');
          }}
          style={styles.searchBar}
        />
        <Button
          mode="contained"
          compact
          onPress={handleSearchSubmit}
          style={styles.searchBtn}
        >
          Search
        </Button>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.helperText}>Loading customer records...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Button
            mode="contained"
            onPress={() =>
              fetchCustomers({ pageNum: 1, q: activeQuery, append: false })
            }
          >
            Retry
          </Button>
        </View>
      ) : (
        <FlatList
          data={customers}
          keyExtractor={(item, idx) =>
            `${item.view_path || item.meter_no || item.customer_id || 'row'}_${idx}`
          }
          renderItem={renderCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() =>
                fetchCustomers({ pageNum: 1, q: activeQuery, append: false })
              }
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text style={styles.helperText}>No customer records found.</Text>
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={styles.footerLoader}
                color={COLORS.primary}
              />
            ) : null
          }
        />
      )}

      <FAB
        icon="map-marker-plus"
        label="Add Customer"
        style={styles.fab}
        color={COLORS.light}
        onPress={() => navigation.navigate(ROUTES.water_sewer_map)}
      />

      <Modal
        visible={detailVisible}
        animationType="slide"
        onRequestClose={() => setDetailVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Customer Details</Text>
            <IconButton
              icon="close"
              onPress={() => setDetailVisible(false)}
            />
          </View>
          <Divider />
          {detailLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <Text style={styles.helperText}>Loading customer details...</Text>
            </View>
          ) : detailError ? (
            <View style={styles.centered}>
              <Text style={styles.errorText}>{detailError}</Text>
              <Button
                mode="contained"
                onPress={() => openCustomerDetail(detailViewPath)}
              >
                Retry
              </Button>
            </View>
          ) : detailRecord ? (
            <ScrollView contentContainerStyle={styles.detailScroll}>
              <DetailRow label="BIN" value={detailRecord.bin} />
              <DetailRow
                label="Customer ID"
                value={detailRecord.customer_id || detailRecord.meter_no}
              />
              <DetailRow label="Meter Number" value={detailRecord.meter_no} />
              <DetailRow label="Owner Name" value={detailRecord.name} />
              <DetailRow
                label="Phone Number"
                value={detailRecord.phone_number}
              />
              <DetailRow label="Address" value={detailRecord.address} />
              <DetailRow
                label="NIS Description"
                value={detailRecord.nis_description}
              />
              <DetailRow label="Type" value={detailRecord.type} />
              <DetailRow
                label="Zone Code"
                value={detailRecord.zone_name || detailRecord.zone_code}
              />
              <DetailRow
                label="Water Pipe Code"
                value={detailRecord.water_pipe_id}
              />
              <DetailRow
                label="Sanitation Type Code"
                value={detailRecord.sanitation_type_code}
              />
              <DetailRow
                label="Sanitation Type Description"
                value={detailRecord.sanitation_type_description}
              />
              <DetailRow
                label="Effluent Outlet Connection"
                value={
                  detailRecord.effluent_connection_type_name ||
                  detailRecord.effluent_connection_type_id
                }
              />
              <DetailRow label="Sewer Code" value={detailRecord.sewer_code} />
              <DetailRow
                label="South Coordinates (Lat)"
                value={
                  detailRecord.south_coordinates ??
                  detailRecord.lat ??
                  detailRecord.south
                }
              />
              <DetailRow
                label="East Coordinates (Lng)"
                value={
                  detailRecord.east_coordinates ??
                  detailRecord.lng ??
                  detailRecord.east
                }
              />
              <DetailRow
                label="Piped Household IDs"
                value={detailRecord.piped_household_ids}
              />
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
};

export default WaterSewerCustomersScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACINGS.sm,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: COLORS.light,
  },
  searchBar: {
    flex: 1,
    elevation: 1,
    backgroundColor: '#F4F6FA',
    height: 44,
  },
  searchBtn: {
    borderRadius: 6,
  },
  listContent: {
    padding: SPACINGS.sm,
    paddingBottom: 90,
  },
  card: {
    marginBottom: 10,
    backgroundColor: COLORS.light,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  typeChip: {
    backgroundColor: '#E8EFF8',
  },
  typeChipText: {
    fontSize: 12,
    color: COLORS.primary,
  },
  cardMeta: {
    fontSize: 13,
    color: COLORS.darkGrey,
    marginTop: 2,
  },
  cardActions: {
    justifyContent: 'flex-end',
    paddingTop: 0,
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
    textAlign: 'center',
  },
  errorText: {
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: 12,
  },
  footerLoader: {
    marginVertical: 16,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    backgroundColor: COLORS.primary,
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
