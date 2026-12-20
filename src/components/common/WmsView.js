import React from "react";
import { ScrollView, StyleSheet, TouchableOpacity } from "react-native";
import { Dialog, Divider, Portal, Checkbox, Text } from "react-native-paper";
import { useSelector } from "react-redux";

import { COLORS } from "../../core/theme";

const LayerRow = ({ label, checked, onPress }) => (
  <TouchableOpacity
    style={styles.checkboxRow}
    activeOpacity={0.9}
    onPress={onPress}
  >
    <Checkbox
      color={COLORS.primary}
      status={checked ? "checked" : "unchecked"}
    />
    <Text style={styles.text}>{label}</Text>
  </TouchableOpacity>
);

const WmsView = ({
  mode,
  visible,
  onDismiss,
  onWmsPress,
  onRoadWmsPress,
  onWardWmsPress,
  onContainmentWmsPress,
  onSewerWmsPress,
  onWaterSupplyWmsPress,
  isWmsOn,
  isRoadWmsOn,
  isWardWmsOn,
  isContainmentWmsOn,
  isSewerWmsOn,
  isWaterSupplyWmsOn,
}) => {
  const { contentsLabel } = useSelector((state) => state.auth);
  const getLabel = (key) => contentsLabel?.[key] || key;

  return (
    <Portal>
      <Dialog
        style={styles.container}
        visible={visible}
        onDismiss={onDismiss}
        theme={{ roundness: 2 }}
      >
        <Dialog.Content>
          <Dialog.Title style={styles.title}>
            {getLabel("WMS layers")}
          </Dialog.Title>

          <Divider />
          <ScrollView style={styles.list}>
            {onWmsPress && (
              <LayerRow
                label={
                  mode === "Containment"
                    ? getLabel("Containment")
                    : getLabel("Building")
                }
                checked={isWmsOn}
                onPress={onWmsPress}
              />
            )}
            {onContainmentWmsPress && (
              <LayerRow
                label={getLabel("Containment")}
                checked={isContainmentWmsOn}
                onPress={onContainmentWmsPress}
              />
            )}
            {onRoadWmsPress && (
              <LayerRow
                label={getLabel("Road")}
                checked={isRoadWmsOn}
                onPress={onRoadWmsPress}
              />
            )}
            {onWardWmsPress && (
              <LayerRow
                label={getLabel("Ward")}
                checked={isWardWmsOn}
                onPress={onWardWmsPress}
              />
            )}
            {onSewerWmsPress && (
              <LayerRow
                label={getLabel("Sewer")}
                checked={isSewerWmsOn}
                onPress={onSewerWmsPress}
              />
            )}
            {onWaterSupplyWmsPress && (
              <LayerRow
                label={getLabel("Water Supply")}
                checked={isWaterSupplyWmsOn}
                onPress={onWaterSupplyWmsPress}
              />
            )}
          </ScrollView>
        </Dialog.Content>
      </Dialog>
    </Portal>
  );
};

const styles = StyleSheet.create({
  title: {
    textAlign: "center",
  },
  list: {
    maxHeight: 360,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingVertical: 2,
  },
  text: {
    fontSize: 18,
  },
  container: {
    alignSelf: "center",
    padding: 10,
    minWidth: 260,
  },
});

export default React.memo(WmsView);
