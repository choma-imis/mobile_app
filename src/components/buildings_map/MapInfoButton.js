import React from 'react';
import {StyleSheet} from 'react-native';
import {useSelector} from 'react-redux';
import {FAB} from 'react-native-paper';

import {COLORS, SPACINGS} from '../../core/theme';

import Icon from 'react-native-vector-icons/Ionicons';

const MapInfoButton = ({onPress, buildingCoords}) => {
  // const {buildingCoords} = useSelector(state => state.map);

  // check if building coords has elements
  const enabled = buildingCoords.length >= 4;
  console.log('MapInforButton', enabled, buildingCoords.length);

  const handleInfoPress = () => {
    onPress(true);
  };

  return (
    <FAB
      style={[
        styles.fab,
        {backgroundColor: enabled ? COLORS.primary : COLORS.disabled},
      ]}
      disabled={!enabled}
      color={COLORS.light}
      animated={false}
      onPress={handleInfoPress}
      icon={() => <Icon name="save" size={25} color="white" />}
      theme={{
        colors: {
          primary: enabled ? COLORS.accent : COLORS.lightGrey,
        },
      }}
    />
  );
};

export default React.memo(MapInfoButton);

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    margin: SPACINGS.sm,
    left: 0,
    bottom: 0,
  },
});
