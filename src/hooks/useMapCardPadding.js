import { useCallback, useMemo, useState } from 'react';

const CARD_BOTTOM_OFFSET = 16;
const GAP = 8;

/**
 * Keeps Google's zoom buttons above a card that floats over the bottom of a map.
 * The padding only grows: shrinking it would shift the map under the user's
 * finger each time the card's content changes.
 */
const useMapCardPadding = () => {
  const [cardHeight, setCardHeight] = useState(0);

  const onCardLayout = useCallback(({ nativeEvent }) => {
    const height = Math.ceil(nativeEvent.layout.height);
    setCardHeight(prev => Math.max(prev, height));
  }, []);

  const mapPadding = useMemo(
    () => ({
      top: 0,
      left: 0,
      right: 0,
      bottom: cardHeight + CARD_BOTTOM_OFFSET + GAP,
    }),
    [cardHeight],
  );

  return { mapPadding, onCardLayout };
};

export default useMapCardPadding;
