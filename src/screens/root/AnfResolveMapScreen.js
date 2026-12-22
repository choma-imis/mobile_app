import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Marker, WMSTile } from 'react-native-maps';
import {
  ActivityIndicator,
  Button,
  Card,
  FAB,
  RadioButton,
  Text,
} from 'react-native-paper';
import IonIcon from 'react-native-vector-icons/Ionicons';
import { useSelector } from 'react-redux';

import { Header } from '../../components/headers';
import MapComponent from '../../components/mapcomponent/MapComponent';
import WmsView from '../../components/common/WmsView';
import { ErrorMessage } from '../../components/errorComponent';
import { usePermissionContext } from '../../hooks/PermissionContext';
import useMapCardPadding from '../../hooks/useMapCardPadding';
import {
  extractWmsUrl,
  getBuildingWmslink,
  getContainmentWmslink,
  getRoadWmsLink,
  getSewerWmsLink,
  getWardWmsLink,
  getWaterSupplyWmsLink,
} from '../../service/building_service';
import { getBuildingByPoint } from '../../service/water_sewer_service';
import { resolveAnfApplication } from '../../service/supervisor_service';
import { squareAround } from '../../components/dynamic_form/anfRules';
import { ROUTES } from '../../core/constants/routes';
import { COLORS } from '../../core/theme';

const InfoRow = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value ?? 'N/A'}</Text>
  </View>
);

const AnfResolveMapScreen = ({ navigation, route }) => {
  const { contentsLabel } = useSelector(state => state.auth);
  const getLabel = key => contentsLabel?.[key] || key;
  const application = route?.params?.application;

  const { permissionStatus, locationEnabled, requestPermissions } =
    usePermissionContext();
  const { mapPadding, onCardLayout } = useMapCardPadding();
  // Ignores lookups that finish after a newer tap or after Remove Marker
  const lookupSeqRef = useRef(0);

  const [tappedPoint, setTappedPoint] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [building, setBuilding] = useState(null);
  // Only true when the server confirms the point has no building
  const [noBuilding, setNoBuilding] = useState(false);
  const [containments, setContainments] = useState([]);
  const [selectedContainmentId, setSelectedContainmentId] = useState(null);
  const [lookupMessage, setLookupMessage] = useState(null);
  const [resolving, setResolving] = useState(false);
  const foundBin = building ? String(building.bin) : null;

  const [showWmsDialog, setShowWmsDialog] = useState(false);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showContainments, setShowContainments] = useState(true);
  const [showRoads, setShowRoads] = useState(false);
  const [showWards, setShowWards] = useState(false);
  const [showSewers, setShowSewers] = useState(false);
  const [showWaterSupply, setShowWaterSupply] = useState(false);
  const [wmsUrls, setWmsUrls] = useState({});

  useEffect(() => {
    if (!permissionStatus || !locationEnabled) {
      requestPermissions();
    }
  }, [permissionStatus, locationEnabled, requestPermissions]);

  useEffect(() => {
    Promise.allSettled([
      getBuildingWmslink(),
      getContainmentWmslink(),
      getRoadWmsLink(),
      getWardWmsLink(),
      getSewerWmsLink(),
      getWaterSupplyWmsLink(),
    ]).then(([bRes, cRes, rRes, wRes, sRes, wsRes]) => {
      setWmsUrls({
        buildings:
          bRes.status === 'fulfilled'
            ? extractWmsUrl(bRes.value.data, ['buildings'])
            : '',
        containments:
          cRes.status === 'fulfilled'
            ? extractWmsUrl(cRes.value.data, ['containments', 'containment'])
            : '',
        roads:
          rRes.status === 'fulfilled'
            ? extractWmsUrl(rRes.value.data, ['roads'])
            : '',
        wards:
          wRes.status === 'fulfilled'
            ? extractWmsUrl(wRes.value.data, ['wards'])
            : '',
        sewers:
          sRes.status === 'fulfilled'
            ? extractWmsUrl(sRes.value.data, ['sewers', 'sewer'])
            : '',
        waterSupply:
          wsRes.status === 'fulfilled'
            ? extractWmsUrl(wsRes.value.data, [
                'water-supply',
                'water_supply',
                'waterSupply',
              ])
            : '',
      });
    });
  }, []);

  const handleClearMarker = useCallback(() => {
    lookupSeqRef.current += 1;
    setLookupLoading(false);
    setTappedPoint(null);
    setBuilding(null);
    setNoBuilding(false);
    setContainments([]);
    setSelectedContainmentId(null);
    setLookupMessage(null);
  }, []);

  const handleMapPress = async event => {
    const seq = ++lookupSeqRef.current;
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setTappedPoint({ latitude, longitude });
    setLookupLoading(true);
    setBuilding(null);
    setNoBuilding(false);
    setContainments([]);
    setSelectedContainmentId(null);
    setLookupMessage(null);

    try {
      const res = await getBuildingByPoint(latitude, longitude);
      if (seq !== lookupSeqRef.current) {
        return;
      }
      const body = res?.data || {};
      const data = body.data || {};
      if (data.found === true && data.building?.bin) {
        const list = Array.isArray(data.containments) ? data.containments : [];
        setBuilding(data.building);
        setContainments(list);
        if (list.length === 1) {
          setSelectedContainmentId(String(list[0].id));
        }
      } else if (data.found === false) {
        setNoBuilding(true);
      } else {
        setLookupMessage(body.message || 'Failed to look up building.');
      }
    } catch (err) {
      if (seq !== lookupSeqRef.current) {
        return;
      }
      setLookupMessage(
        err?.response?.data?.message || 'Failed to look up building.',
      );
    } finally {
      if (seq === lookupSeqRef.current) {
        setLookupLoading(false);
      }
    }
  };

  const handleAddBuilding = () =>
    navigation.navigate(ROUTES.add_building, {
      buildingCoords: squareAround(tappedPoint),
      anfApplication: application,
    });

  const handleAddContainment = () =>
    navigation.navigate(ROUTES.add_containment, {
      bin: foundBin,
      application,
    });

  const handleResolve = async () => {
    if (!foundBin || !selectedContainmentId) {
      Alert.alert(
        'Selection Required',
        'Please select a building and one of its containments to resolve ANF.',
      );
      return;
    }
    setResolving(true);
    try {
      await resolveAnfApplication(application.id, {
        bin: foundBin,
        containment_id: selectedContainmentId,
      });
      Alert.alert(
        'ANF Resolved',
        `Application #${application.id} linked to BIN ${foundBin} (Containment ${selectedContainmentId}).`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (err) {
      Alert.alert(
        'Resolve Failed',
        err?.response?.data?.message || 'Could not resolve ANF application.',
      );
    } finally {
      setResolving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Header
        title={`Resolve ANF #${application?.id ?? ''}`}
        showRemoveMarker={Boolean(tappedPoint)}
        onRemoveMarker={handleClearMarker}
        showMapStyle={Boolean(locationEnabled && permissionStatus)}
      />

      {locationEnabled && permissionStatus ? (
        <View style={styles.mapWrapper}>
          <MapComponent
            handleMarkerPress={handleMapPress}
            mapPadding={mapPadding}
            defaultLocationFabStyle={styles.defaultLocFab}
          >
            {tappedPoint ? (
              <Marker
                coordinate={tappedPoint}
                title={foundBin ? `BIN: ${foundBin}` : 'Selected Point'}
              />
            ) : null}

            {showBuildings && wmsUrls.buildings ? (
              <WMSTile
                urlTemplate={wmsUrls.buildings}
                zIndex={1}
                opacity={0.55}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showContainments && wmsUrls.containments ? (
              <WMSTile
                urlTemplate={wmsUrls.containments}
                zIndex={2}
                opacity={0.65}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showRoads && wmsUrls.roads ? (
              <WMSTile
                urlTemplate={wmsUrls.roads}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showWards && wmsUrls.wards ? (
              <WMSTile
                urlTemplate={wmsUrls.wards}
                zIndex={1}
                opacity={0.5}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showSewers && wmsUrls.sewers ? (
              <WMSTile
                urlTemplate={wmsUrls.sewers}
                zIndex={2}
                opacity={0.7}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
            {showWaterSupply && wmsUrls.waterSupply ? (
              <WMSTile
                urlTemplate={wmsUrls.waterSupply}
                zIndex={2}
                opacity={0.7}
                tileSize={256}
                minimumZ={10}
                maximumZ={22}
              />
            ) : null}
          </MapComponent>

          <FAB
            animated={false}
            style={styles.layersFab}
            icon={() => <IonIcon name="layers" size={24} color="white" />}
            onPress={() => setShowWmsDialog(true)}
          />

          <WmsView
            visible={showWmsDialog}
            mode="Building"
            onDismiss={() => setShowWmsDialog(false)}
            onWmsPress={() => setShowBuildings(v => !v)}
            onContainmentWmsPress={() => setShowContainments(v => !v)}
            onRoadWmsPress={() => setShowRoads(v => !v)}
            onWardWmsPress={() => setShowWards(v => !v)}
            onSewerWmsPress={() => setShowSewers(v => !v)}
            onWaterSupplyWmsPress={() => setShowWaterSupply(v => !v)}
            isWmsOn={showBuildings}
            isContainmentWmsOn={showContainments}
            isRoadWmsOn={showRoads}
            isWardWmsOn={showWards}
            isSewerWmsOn={showSewers}
            isWaterSupplyWmsOn={showWaterSupply}
          />

          <Card
            style={styles.bottomCard}
            mode="elevated"
            onLayout={onCardLayout}
          >
            <Card.Content>
              {lookupLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.statusText}>Looking up building...</Text>
                </View>
              ) : foundBin ? (
                <View>
                  <ScrollView style={styles.details}>
                    <Text style={styles.binValue}>BIN: {foundBin}</Text>
                    <InfoRow label="Owner" value={building.owner_name} />
                    <InfoRow label="Ward No" value={building.ward} />
                    <InfoRow label="House No" value={building.house_number} />
                    <InfoRow label="Road Code" value={building.road_code} />
                    <InfoRow label="Floors" value={building.floor_count} />
                    <InfoRow label="Structure" value={building.structure_type} />

                    <Text style={styles.sectionTitle}>
                      {getLabel('Containment Info')}
                    </Text>
                    {containments.length === 0 ? (
                      <Text style={styles.warningText}>
                        {getLabel('No containment linked to this building.')}
                      </Text>
                    ) : null}
                    {containments.map(c => {
                      const cid = String(c.id);
                      return (
                        <TouchableOpacity
                          key={cid}
                          style={styles.containmentRow}
                          onPress={() => setSelectedContainmentId(cid)}
                        >
                          <RadioButton
                            value={cid}
                            status={
                              selectedContainmentId === cid
                                ? 'checked'
                                : 'unchecked'
                            }
                            onPress={() => setSelectedContainmentId(cid)}
                          />
                          <View style={styles.containmentInfo}>
                            <Text style={styles.containmentId}>{cid}</Text>
                            <Text style={styles.containmentMeta}>
                              {c.type || 'Unknown type'} • {c.size ?? 'N/A'} m³
                            </Text>
                            <Text style={styles.containmentMeta}>
                              Constructed: {c.construction_date || 'N/A'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  {containments.length > 0 ? (
                    <Button
                      mode="contained"
                      icon="check-circle"
                      loading={resolving}
                      disabled={resolving || !selectedContainmentId}
                      onPress={handleResolve}
                      style={styles.resolveBtn}
                    >
                      {getLabel('Select This Building')}
                    </Button>
                  ) : (
                    <Button
                      mode="contained"
                      icon="plus-circle"
                      onPress={handleAddContainment}
                      style={styles.resolveBtn}
                    >
                      {getLabel('Add Containment')}
                    </Button>
                  )}
                </View>
              ) : noBuilding ? (
                <View>
                  <Text style={styles.binValue}>
                    {getLabel('No Building Found')}
                  </Text>
                  <Text style={styles.statusText}>
                    {getLabel('No building record exists at this location.')}
                    {`\n${tappedPoint.latitude.toFixed(5)}, ${tappedPoint.longitude.toFixed(5)}`}
                  </Text>
                  <Button
                    mode="contained"
                    icon="home-plus"
                    onPress={handleAddBuilding}
                    style={styles.resolveBtn}
                  >
                    {getLabel('Add Building & Containment')}
                  </Button>
                  <Button mode="text" onPress={handleClearMarker}>
                    {getLabel('Cancel')}
                  </Button>
                </View>
              ) : lookupMessage ? (
                <Text style={styles.errorText}>{lookupMessage}</Text>
              ) : (
                <Text style={styles.statusText}>
                  Tap a building on the map to link Application #
                  {application?.id} and resolve ANF.
                </Text>
              )}
            </Card.Content>
          </Card>
        </View>
      ) : (
        <ErrorMessage message={getLabel('Error: Location Permission Denied')} />
      )}
    </View>
  );
};

export default AnfResolveMapScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mapWrapper: {
    flex: 1,
  },
  layersFab: {
    position: 'absolute',
    top: 16,
    left: 14,
    backgroundColor: COLORS.primary,
  },
  defaultLocFab: {
    top: 84,
    left: 14,
    bottom: undefined,
  },
  bottomCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    backgroundColor: COLORS.light,
    borderRadius: 12,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusText: {
    fontSize: 14,
    color: COLORS.darkGrey,
  },
  binValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  details: {
    maxHeight: 300,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  infoLabel: {
    fontSize: 13,
    color: COLORS.darkGrey,
  },
  infoValue: {
    fontSize: 13,
    color: COLORS.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  sectionTitle: {
    marginTop: 10,
    marginBottom: 4,
    fontWeight: '700',
    color: COLORS.primary,
  },
  warningText: {
    padding: 8,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    fontSize: 13,
  },
  containmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  containmentInfo: {
    flex: 1,
  },
  containmentId: {
    fontWeight: '700',
    color: COLORS.text,
  },
  containmentMeta: {
    fontSize: 12,
    color: COLORS.darkGrey,
  },
  resolveBtn: {
    marginTop: 6,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
  },
});
