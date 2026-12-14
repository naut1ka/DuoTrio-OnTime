import { useEffect, useState } from 'react';
import { cachedPlaceName, coordKey } from '../services/placeLabels';

export default function usePlaceNames(points) {
  const [names, setNames] = useState({});
  const unique = new Map();
  (points || []).forEach((point) => {
    const key = coordKey(point);
    if (key && !unique.has(key)) unique.set(key, point);
  });
  const signature = [...unique.keys()].sort().join(';');

  useEffect(() => {
    let alive = true;
    unique.forEach((point, key) => {
      cachedPlaceName(point).then((name) => {
        if (alive && name) setNames((current) => (current[key] === name ? current : { ...current, [key]: name }));
      });
    });
    return () => {
      alive = false;
    };
  }, [signature]);

  return (point) => names[coordKey(point)] || null;
}
