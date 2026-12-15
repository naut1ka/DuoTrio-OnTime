import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { getCurrentPoint } from '../../hooks/useCurrentLocation';
import Screen from '../../components/Screen';
import Chip from '../../components/Chip';
import PrimaryButton from '../../components/PrimaryButton';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import { formatCoord } from '../../utils/places';
import { colors, fonts, radius, spacing } from '../../theme';

export const DEFAULT_CENTER = [-6.8915, 107.6107];
const MAP_TIMEOUT_MS = 15000;
const MAP_ERROR = 'Peta gagal dimuat. Periksa koneksi internet lalu coba lagi.';

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
}

export function buildMapHtml(center, withMarker) {
  const [lat, lon] = center;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>html,body,#map{height:100%;margin:0;padding:0}</style>
<script>
function send(m){if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(m));}}
function fail(r){send({type:'error',reason:r});}
</script>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="" onerror="fail('script')"></script>
<script>
(function(){
  if(typeof L==='undefined'){fail('script');return;}
  var start=[${lat},${lon}];
  var map=L.map('map').setView(start,16);
  var loaded=false;
  var errors=0;
  var tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  tiles.on('tileload',function(){if(!loaded){loaded=true;send({type:'ready'});}});
  tiles.on('tileerror',function(){errors++;if(!loaded&&errors>=4){fail('tiles');}});
  var marker=null;
  function pick(p){send({type:'pick',latitude:p.lat,longitude:p.lng});}
  function place(lat,lon){
    if(marker){marker.setLatLng([lat,lon]);return;}
    marker=L.marker([lat,lon],{draggable:true}).addTo(map);
    marker.on('dragend',function(){pick(marker.getLatLng());});
  }
  window.setPoint=function(lat,lon){place(lat,lon);map.setView([lat,lon],Math.max(map.getZoom(),16));};
  map.on('click',function(e){place(e.latlng.lat,e.latlng.lng);pick(e.latlng);});
  if(${withMarker ? 'true' : 'false'}){place(start[0],start[1]);}
})();
</script>
</body>
</html>`;
}

export default function MapPickerScreen({ navigation, route }) {
  const params = route.params || {};
  const initial = isPoint(params.initial) ? params.initial : null;
  const [point, setPoint] = useState(initial);
  const [mapStatus, setMapStatus] = useState('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState(null);
  const webRef = useRef(null);
  const pointRef = useRef(point);
  pointRef.current = point;

  const html = useMemo(() => {
    const current = pointRef.current;
    return buildMapHtml(current || DEFAULT_CENTER, Boolean(current));
  }, [reloadKey]);

  useEffect(() => {
    const timer = setTimeout(() => setMapStatus((s) => (s === 'loading' ? 'error' : s)), MAP_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [reloadKey]);

  const retry = () => {
    setMapStatus('loading');
    setReloadKey((k) => k + 1);
  };

  const onMessage = (event) => {
    let data;
    try {
      data = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (!data) return;
    if (data.type === 'ready') setMapStatus('ready');
    else if (data.type === 'error') setMapStatus('error');
    else if (data.type === 'pick') {
      const next = [Number(data.latitude), Number(data.longitude)];
      if (isPoint(next)) {
        setPoint(next);
        setLocationMessage(null);
      }
    }
  };

  const useMyLocation = async () => {
    setLocating(true);
    setLocationMessage(null);
    const result = await getCurrentPoint();
    setLocating(false);
    if (result.status === 'denied') {
      setLocationMessage('Izin lokasi ditolak. Ketuk peta untuk memilih titik.');
      return;
    }
    if (result.status !== 'ready') {
      setLocationMessage(result.message);
      return;
    }
    setPoint(result.point);
    if (webRef.current) webRef.current.injectJavaScript(`window.setPoint && window.setPoint(${result.point[0]}, ${result.point[1]}); true;`);
  };

  const confirm = () => {
    navigation.navigate(
      params.returnTo || 'TripForm',
      { pickedLocation: { target: params.target, name: 'Titik di peta', location: point, source: 'map' } },
      { merge: true, pop: true },
    );
  };

  return (
    <Screen
      scroll={false}
      contentStyle={styles.content}
      footer={<PrimaryButton title="Pakai titik ini" icon="checkmark-outline" onPress={confirm} disabled={!point} />}
    >
      <Text style={styles.hint}>Ketuk peta untuk memilih tujuan, atau geser penandanya.</Text>
      <View style={styles.mapWrap}>
        {mapStatus === 'error' ? (
          <ErrorState message={MAP_ERROR} onRetry={retry} style={styles.mapError} />
        ) : (
          <>
            <WebView
              key={reloadKey}
              ref={webRef}
              testID="map-webview"
              style={styles.map}
              originWhitelist={['*']}
              source={{ html, baseUrl: 'https://duotrio.stei.fun/' }}
              onMessage={onMessage}
              onError={() => setMapStatus('error')}
              javaScriptEnabled
              domStorageEnabled
            />
            {mapStatus === 'loading' ? <LoadingState message="Memuat peta…" style={styles.mapLoading} /> : null}
          </>
        )}
      </View>
      <View style={styles.row}>
        <Chip label={locating ? 'Mencari lokasi…' : 'Pakai lokasi saya'} icon="locate-outline" onPress={useMyLocation} disabled={locating} />
      </View>
      {locationMessage ? <Text style={styles.message}>{locationMessage}</Text> : null}
      <Text style={styles.coord}>{point ? `Titik terpilih: ${formatCoord(point)}` : 'Belum ada titik terpilih'}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.md,
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  mapWrap: {
    flex: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  map: {
    flex: 1,
  },
  mapLoading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
  },
  mapError: {
    flex: 1,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  message: {
    marginTop: spacing.sm,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.textSecondary,
  },
  coord: {
    marginTop: spacing.md,
    fontFamily: fonts.sansBold,
    fontSize: 16,
    color: colors.text,
  },
});
