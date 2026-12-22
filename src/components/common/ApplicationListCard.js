import { View, Pressable } from "react-native";
import React, { memo, useState } from "react";
import { Button, Chip, Divider, Text, Subheading } from "react-native-paper";
import { COLORS } from "../../core/theme";
import { StyleSheet } from "react-native";
import dayjs from "dayjs";
import Icon from "react-native-vector-icons/MaterialCommunityIcons";
import { useSelector } from "react-redux";

const ApplicationListCard = ({ item, onCall, onLocation, onStart, onResolveAnf }) => {
  const [expanded, setExpanded] = useState(true);
  const isAnf = Boolean(item?.is_anf);
  const formatSize = (value) => {
    if (!value) return "N/A"; // Handle undefined or null values
    return value.startsWith("{") ? value.replace(/[{}]/g, "") : value;
  };

  const { contentsLabel } = useSelector((state) => state.auth);
  const getLabel = (key) => contentsLabel?.[key] || key;

  return (
    <View style={styles.container}>
      <Pressable style={styles.header} onPress={() => setExpanded(!expanded)}>
        <Icon name="file" color={COLORS.primary} size={22} />
        <Subheading style={styles.title} numberOfLines={1}>{`${getLabel(
          "Application ID"
        )}: #${item?.id ? item?.id : "N/A"} `}</Subheading>
        {isAnf ? (
          <Chip
            compact
            style={styles.anfChip}
            textStyle={styles.anfChipText}
          >
            ANF
          </Chip>
        ) : null}
        <Icon name={expanded ? "chevron-up" : "chevron-down"} size={22} />
      </Pressable>

      {expanded && (
        <>
          <Divider />
          <Divider />
          <Divider style={styles.divider} />
          <View style={styles.row}>
            <Text>{getLabel("Application Date")}: </Text>
            <Text style={styles.text}>
              {item?.application_date
                ? dayjs(item?.application_date).format("DD MMMM YYYY")
                : "N/A"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("House Number")}: </Text>
            <Text style={styles.text}>
              {item?.building_house_number
                ? item?.building_house_number
                : "N/A"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("BIN")}: </Text>
            <Text style={styles.text}>{item?.bin ? item?.bin : "N/A"}</Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Ward")}: </Text>
            <Text style={styles.text}>{item?.ward ? item?.ward : "N/A"}</Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Applicant's Name")}: </Text>
            <Text style={styles.text}>
              {item?.applicant_name ? item?.applicant_name : "N/A"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Applicant's Gender")}:</Text>
            <Text style={styles.text}>{item?.applicant_gender ?? "N/A"}</Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Applicant's Contact")}:</Text>
            <Text style={styles.text}>
              {item?.applicant_contact ? item?.applicant_contact : "N/A"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Emergency Desluding Status")}:</Text>
            <Text style={styles.text}>
              {item?.emergency_desludging_status ? "Yes" : "No"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Preferred Desludging Vehicle Size (m³)")}:</Text>
            <Text style={styles.text}>
              {item?.desludging_vehicle_size ?? "N/A"}
            </Text>
          </View>
          <View style={styles.row}>
            <Text>{getLabel("Road width (m)")}: </Text>
            <Text style={styles.text}>{item?.carrying_width ?? "N/A"}</Text>
          </View>
          {item?.containment_id && (
            <View style={styles.row}>
              <Text>{getLabel("Containment Id")}: </Text>
              <Text style={styles.text}>
                {formatSize(item?.containment_id)}
              </Text>
            </View>
          )}
          {item?.containment_size && (
            <View style={styles.row}>
              <Text>{getLabel("Containment Size (m³)")}:</Text>
              <Text style={styles.text}>
                {formatSize(item?.containment_size)}
              </Text>
            </View>
          )}
          <View style={styles.row}>
            <Text>{getLabel("Proposed Emptying Date")}:</Text>
            <Text style={styles.text}>
              {item?.proposed_emptying_date
                ? dayjs(item?.proposed_emptying_date).format("DD MMMM YYYY")
                : "N/A"}
            </Text>
          </View>
          {isAnf ? (
            <View style={styles.anfBox}>
              <Text style={styles.anfTitle}>
                Address Not Found (ANF)
              </Text>
              <View style={styles.rowCompact}>
                <Text style={styles.anfLabel}>ANF Locality: </Text>
                <Text style={styles.text}>
                  {item?.anf_locality || "N/A"}
                </Text>
              </View>
              <View style={styles.rowCompact}>
                <Text style={styles.anfLabel}>Nearest Locality: </Text>
                <Text style={styles.text}>
                  {item?.anf_nearest_locality || "N/A"}
                </Text>
              </View>
              {onResolveAnf ? (
                <Button
                  mode="contained"
                  icon="map-marker-check"
                  style={styles.resolveBtn}
                  onPress={onResolveAnf}
                >
                  Resolve ANF on Map
                </Button>
              ) : null}
            </View>
          ) : null}
        </>
      )}
      <Divider />
      <Divider />
      <Divider style={styles.divider} />
      <View style={styles.footer}>
        <Icon name="phone" size={20} color={COLORS.primary} onPress={onCall} />
        <Icon
          name="map"
          size={20}
          color={COLORS.primary}
          onPress={onLocation}
        />
        <Icon
          name="form-select"
          size={20}
          color={COLORS.primary}
          onPress={onStart}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 10,
    marginVertical: 10,
    elevation: 3,
    marginHorizontal: 2,
    borderRadius: 10,
    backgroundColor: COLORS.light,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    marginBottom: 10,
  },
  title: {
    fontWeight: "bold",
    overflow: "hidden",
    paddingHorizontal: 30,
  },
  row: {
    marginVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  text: {
    paddingHorizontal: 5,
  },
  divider: {
    marginBottom: 10,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  anfChip: {
    backgroundColor: "#FDECEC",
    marginRight: 6,
  },
  anfChipText: {
    color: "#B42318",
    fontWeight: "700",
    fontSize: 12,
  },
  anfBox: {
    backgroundColor: "#FFF6ED",
    borderWidth: 1,
    borderColor: "#FDB022",
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  anfTitle: {
    fontWeight: "700",
    color: "#B54708",
    marginBottom: 4,
  },
  anfLabel: {
    fontWeight: "600",
    color: COLORS.darkGrey,
  },
  rowCompact: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 3,
    flexWrap: "wrap",
  },
  resolveBtn: {
    marginTop: 8,
    backgroundColor: "#B54708",
  },
});

export default memo(ApplicationListCard);
